-- RYZELFit : bloquer un joueur, retirer une preuve, effacer son compte.
-- Les fichiers vidéo se suppriment par l'API de stockage, jamais en SQL : la base dit quoi
-- effacer, le site l'efface aussitôt, et la tâche de nuit rattrape ce qui aurait échoué.

-- Une valeur ajoutée ici n'est utilisable qu'après cette migration : elle n'apparaît que dans des
-- corps de fonctions plpgsql, ou comparée en texte.
alter type public.preuve_statut add value 'retiree';

create table public.blocks (
  blocker uuid not null references public.profiles (id) on delete cascade,
  blocked uuid not null references public.profiles (id) on delete cascade,
  -- Copié ici : on ne voit plus le profil de quelqu'un qu'on a bloqué.
  username text not null,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked),
  check (blocker <> blocked)
);
create index on public.blocks (blocked);

-- Vidéos dont la preuve a disparu avec un compte ou une quête.
create table public.video_trash (path text primary key, created_at timestamptz not null default now());

-- Un joueur qui part n'emporte pas l'historique de ses alliés.
alter table public.proofs alter column reviewer_id drop not null;
alter table public.proofs drop constraint proofs_reviewer_id_fkey;
alter table public.proofs add constraint proofs_reviewer_id_fkey
  foreign key (reviewer_id) references public.profiles (id) on delete set null;
alter table public.challenge_proofs alter column reviewer_id drop not null;
alter table public.challenge_proofs drop constraint challenge_proofs_reviewer_id_fkey;
alter table public.challenge_proofs add constraint challenge_proofs_reviewer_id_fkey
  foreign key (reviewer_id) references public.profiles (id) on delete set null;
alter table public.challenges alter column created_by drop not null;
alter table public.challenges drop constraint challenges_created_by_fkey;
alter table public.challenges add constraint challenges_created_by_fkey
  foreign key (created_by) references public.profiles (id) on delete set null;

-- ───────────── Fonctions internes ─────────────

create function private.blocked(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.blocks where (blocker = a and blocked = b) or (blocker = b and blocked = a));
$$;

create function private.trash_video() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.video_trash (path) values (old.path) on conflict do nothing;
  return null;
end $$;
create trigger trash_video after delete on public.proofs
  for each row when (old.purged_at is null) execute function private.trash_video();
create trigger trash_video after delete on public.challenge_proofs
  for each row when (old.purged_at is null) execute function private.trash_video();

-- Une preuve retirée compte comme un essai : la quête redevient à faire s'il en reste un.
create function private.withdraw_quest_proof(p_proof uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_proof public.proofs;
begin
  update public.proofs set status = 'retiree' where id = p_proof and status = 'en_attente' returning * into v_proof;
  if not found then return; end if;
  update public.quests set status = case when v_proof.attempt = 1 then 'a_faire' else 'refusee' end::public.quete_statut
    where id = v_proof.quest_id;
end $$;

-- Retire un joueur d'un raid ouvert, comme s'il n'y était jamais entré : ses points partent
-- avec lui, et le boss est ramené à la mesure de l'équipe restante.
create function private.leave_raid(p_raid uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_raid public.raids; v_member public.raid_members; v_daily integer;
begin
  select * into v_raid from public.raids where id = p_raid for update;
  if not found or v_raid.status not in ('recrute', 'en_cours') then return; end if;
  delete from public.raid_members where raid_id = p_raid and user_id = p_user returning * into v_member;
  if not found then return; end if;
  if v_raid.status = 'recrute' then
    if v_raid.created_by = p_user then
      update public.raids set status = 'annule', finished_at = now() where id = p_raid;
    elsif not exists (select 1 from public.raid_members where raid_id = p_raid and answer = 'invite') then
      perform private.start_raid(p_raid);
    end if;
    return;
  end if;
  if v_member.answer <> 'accepte' then return; end if;
  delete from public.raid_hits where raid_id = p_raid and user_id = p_user;
  select sum(daily) into v_daily from public.raid_members where raid_id = p_raid and answer = 'accepte';
  if v_daily is null then
    update public.raids set status = 'annule', finished_at = now() where id = p_raid;
    return;
  end if;
  update public.raids r set damage = r.damage - v_member.damage,
    hp = greatest(1, round(v_daily * private.raid_effort(r.days) * (select b.factor from public.raid_bosses b where b.id = r.boss_id)))
    where r.id = p_raid;
  perform private.settle_raid(p_raid);
end $$;

-- Avant l'effacement d'un compte, quelle qu'en soit l'origine : personne ne reste bloqué par le départ.
-- Les raids d'abord, pour qu'aucune récompense n'aille au profil en cours d'effacement.
create function private.close_account() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  for v_id in select r.id from public.raids r join public.raid_members m on m.raid_id = r.id
    where m.user_id = old.id and r.status in ('recrute', 'en_cours') order by r.id
  loop perform private.leave_raid(v_id, old.id); end loop;
  update public.challenges c set status = 'annule'
    where c.status in ('propose', 'en_cours') and private.in_challenge(c.id, old.id);
  -- Les vidéos qui attendaient son verdict sont acceptées, comme après 24 heures sans réponse.
  for v_id in select id from public.proofs where reviewer_id = old.id and status = 'en_attente' order by created_at
  loop perform private.validate_proof(v_id, true, null); end loop;
  for v_id in select id from public.challenge_proofs where reviewer_id = old.id and status = 'en_attente' order by created_at
  loop perform private.validate_versus_proof(v_id, true, null); end loop;
  return old;
end $$;
create trigger close_account before delete on public.profiles
  for each row execute function private.close_account();

-- ───────────── Actions du joueur ─────────────

-- Renvoie le chemin de la vidéo à effacer. Une preuve déjà jugée garde son résultat et son XP.
create function public.withdraw_proof(p_proof uuid, p_versus boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.require_user(); v_path text; v_challenge uuid;
begin
  if p_versus then
    select path, challenge_id into v_path, v_challenge from public.challenge_proofs
      where id = p_proof and user_id = v_me and purged_at is null;
    if not found then raise exception 'Cette vidéo est déjà effacée.'; end if;
    perform 1 from public.challenges where id = v_challenge for update;
    update public.challenge_proofs set status = 'retiree' where id = p_proof and status = 'en_attente';
    perform private.settle_challenge(v_challenge);
  else
    select path into v_path from public.proofs where id = p_proof and user_id = v_me and purged_at is null;
    if not found then raise exception 'Cette vidéo est déjà effacée.'; end if;
    perform private.withdraw_quest_proof(p_proof);
  end if;
  return v_path;
end $$;

create function public.block_player(p_player uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.require_user(); v_id uuid;
begin
  -- Même verrou que accept_invite : un lien ouvert au même instant ne recrée pas l'alliance.
  perform pg_advisory_xact_lock(hashtextextended('allies' || least(v_me, p_player)::text || greatest(v_me, p_player)::text, 0));
  if p_player is null or not private.are_friends(v_me, p_player) then raise exception 'Ce joueur n''est plus ton allié.'; end if;
  insert into public.blocks (blocker, blocked, username)
    select v_me, id, coalesce(username, 'Joueur') from public.profiles where id = p_player on conflict do nothing;
  delete from public.friendships where user_a = least(v_me, p_player) and user_b = greatest(v_me, p_player);

  -- Ses vidéos qui attendaient mon verdict : acceptées, son effort ne dépend plus de moi.
  for v_id in select id from public.proofs where user_id = p_player and reviewer_id = v_me and status = 'en_attente' order by created_at
  loop perform private.validate_proof(v_id, true, null); end loop;
  for v_id in select id from public.challenge_proofs where user_id = p_player and reviewer_id = v_me and status = 'en_attente' order by created_at
  loop perform private.validate_versus_proof(v_id, true, null); end loop;
  -- Les miennes : retirées, et non validées, sinon bloquer rapporterait de l'XP.
  for v_id in select id from public.proofs where user_id = v_me and reviewer_id = p_player and status = 'en_attente'
  loop perform private.withdraw_quest_proof(v_id); end loop;

  for v_id in select c.id from public.challenges c where c.status in ('propose', 'en_cours')
    and private.in_challenge(c.id, v_me) and private.in_challenge(c.id, p_player) order by c.id
  loop
    perform 1 from public.challenges where id = v_id for update;
    update public.challenge_proofs set status = 'retiree' where challenge_id = v_id and user_id = v_me and status = 'en_attente';
    -- Un versus arrivé à terme garde son vainqueur ; les autres s'arrêtent là.
    perform private.settle_challenge(v_id);
    update public.challenges set status = 'annule' where id = v_id and status in ('propose', 'en_cours');
  end loop;

  for v_id in select r.id from public.raids r where r.status in ('recrute', 'en_cours')
    and private.in_raid(r.id, v_me) and private.in_raid(r.id, p_player) order by r.id
  loop perform private.leave_raid(v_id, v_me); end loop;

  delete from public.quests where user_id = v_me and created_by = p_player and status = 'a_faire';
end $$;

create function public.unblock_player(p_player uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.blocks where blocker = private.require_user() and blocked = p_player;
$$;

-- ───────────── Fonctions existantes, complétées ─────────────

-- Le lien d'un joueur qui m'a bloqué, ou que j'ai bloqué, se comporte comme un lien périmé.
create or replace function public.peek_invite(p_code text) returns text
language sql stable security definer set search_path = '' as $$
  select p.username from public.invites i join public.profiles p on p.id = i.user_id
  where i.code = p_code and p.onboarded_at is not null and not private.blocked(p.id, auth.uid());
$$;

create or replace function public.accept_invite(p_code text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.require_user(); v_host uuid;
begin
  select user_id into v_host from public.invites where code = p_code;
  if v_host is null then raise exception 'Ce lien d''invitation n''est plus valable.'; end if;
  if v_host = v_me then raise exception 'C''est ton propre lien : envoie-le à un ami.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('allies' || least(v_me, v_host)::text || greatest(v_me, v_host)::text, 0));
  if private.blocked(v_me, v_host) then raise exception 'Ce lien d''invitation n''est plus valable.'; end if;
  insert into public.friendships (user_a, user_b)
    values (least(v_me, v_host), greatest(v_me, v_host)) on conflict do nothing;
end $$;

-- ───────────── Droits et RLS ─────────────

revoke all on public.blocks, public.video_trash from anon, authenticated;
grant select on public.blocks to authenticated;
grant all on public.blocks, public.video_trash to service_role;
alter table public.blocks enable row level security;
alter table public.video_trash enable row level security;
-- Seul l'auteur du blocage le voit : l'autre n'en est pas informé.
create policy "soi" on public.blocks for select to authenticated using (blocker = (select auth.uid()));

revoke execute on function private.blocked(uuid, uuid), private.trash_video(), private.withdraw_quest_proof(uuid),
  private.leave_raid(uuid, uuid), private.close_account() from public, anon, authenticated;
grant execute on function private.blocked(uuid, uuid) to authenticated;
revoke execute on function public.withdraw_proof(uuid, boolean), public.block_player(uuid), public.unblock_player(uuid) from public, anon;
grant execute on function public.withdraw_proof(uuid, boolean), public.block_player(uuid), public.unblock_player(uuid) to authenticated;

-- Le juge perd l'accès à la vidéo dès qu'elle est retirée ou que l'un des deux bloque l'autre.
drop policy "preuves : auteur et validateur" on storage.objects;
create policy "preuves : auteur et validateur" on storage.objects for select to authenticated
  using (bucket_id = 'preuves' and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or exists (select 1 from public.proofs p where p.path = objects.name and p.reviewer_id = (select auth.uid())
      and p.status::text <> 'retiree' and not private.blocked(p.user_id, p.reviewer_id))
  ));
drop policy "preuves : adversaire du versus" on storage.objects;
create policy "preuves : adversaire du versus" on storage.objects for select to authenticated
  using (bucket_id = 'preuves' and exists (
    select 1 from public.challenge_proofs p where p.path = objects.name and p.reviewer_id = (select auth.uid())
      and p.status::text <> 'retiree' and not private.blocked(p.user_id, p.reviewer_id)
  ));

-- Finitions : reprise d'un envoi coupé sans doublon, emblème du joueur.

create or replace function public.submit_proof(p_quest uuid, p_path text, p_reported integer, p_reviewer uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := private.require_user(); v_quest public.quests;
  v_attempts integer; v_today date := private.today(v_me); v_id uuid;
begin
  select * into v_quest from public.quests where id = p_quest and user_id = v_me for update;
  if not found then raise exception 'Quête introuvable.'; end if;
  -- Renvoi après une coupure : cette vidéo est déjà enregistrée, on redonne la même preuve.
  select id into v_id from public.proofs where path = p_path and user_id = v_me;
  if found then return v_id; end if;
  if v_quest.status not in ('a_faire', 'refusee') then raise exception 'Une preuve est déjà envoyée pour cette quête.'; end if;
  select count(*) into v_attempts from public.proofs where quest_id = p_quest;
  if v_attempts >= 2 then raise exception 'Cette quête a déjà eu ses deux essais.'; end if;
  -- Une preuve refusée peut être refaite jusqu'au lendemain.
  if v_quest.quest_date <> v_today and not (v_attempts = 1 and v_quest.quest_date = v_today - 1) then
    raise exception 'Cette quête n''est pas prévue aujourd''hui.';
  end if;
  if not private.are_friends(v_me, p_reviewer) then raise exception 'Choisis un ami pour valider ta preuve.'; end if;
  if p_path not like v_me::text || '/' || p_quest::text || '/%' or not exists (
    select 1 from storage.objects where bucket_id = 'preuves' and name = p_path
  ) then raise exception 'La vidéo n''est pas arrivée. Renvoie-la.'; end if;

  insert into public.proofs (quest_id, user_id, reviewer_id, attempt, path, reported, gesture)
    values (p_quest, v_me, p_reviewer, v_attempts + 1, p_path, p_reported, private.gesture(v_today))
    returning id into v_id;
  update public.quests set status = 'en_attente' where id = p_quest;
  return v_id;
end $$;

create or replace function public.submit_versus_proof(p_challenge uuid, p_path text, p_reported integer) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := private.require_user(); v_challenge public.challenges;
  v_rival uuid; v_unit public.unite; v_max integer; v_id uuid;
begin
  select * into v_challenge from public.challenges where id = p_challenge for update;
  if not found or not private.in_challenge(p_challenge, v_me) then raise exception 'Défi introuvable.'; end if;
  -- Renvoi après une coupure : cette vidéo est déjà enregistrée, on redonne la même preuve.
  select id into v_id from public.challenge_proofs where path = p_path and user_id = v_me;
  if found then return v_id; end if;
  if v_challenge.status <> 'en_cours' or v_challenge.ends_at <= now() then raise exception 'Ce versus est terminé.'; end if;
  select user_id into v_rival from public.challenge_members where challenge_id = p_challenge and user_id <> v_me;
  if v_rival is null then raise exception 'Ton adversaire a quitté l''application.'; end if;

  select unit into v_unit from public.exercises where id = v_challenge.exercise_id;
  v_max := case v_unit when 'reps' then 500 when 'secondes' then 3600 else 180 end;
  if p_reported is null or p_reported not between 1 and v_max then
    raise exception 'Une preuve compte entre 1 et %.', v_max;
  end if;
  if (select count(*) from public.challenge_proofs where challenge_id = p_challenge and user_id = v_me
      and created_at > now() - interval '24 hours') >= 5 then
    raise exception 'Cinq vidéos au maximum par 24 heures. Regroupe tes séries.';
  end if;
  if p_path is null or p_path not like v_me::text || '/' || p_challenge::text || '/%' or not exists (
    select 1 from storage.objects where bucket_id = 'preuves' and name = p_path
  ) then raise exception 'La vidéo n''est pas arrivée. Renvoie-la.'; end if;

  insert into public.challenge_proofs (challenge_id, user_id, reviewer_id, path, reported, gesture)
    values (p_challenge, v_me, v_rival, p_path, p_reported, private.gesture(private.today(v_me)))
    returning id into v_id;
  return v_id;
end $$;

-- Un emblème dessiné plutôt qu'une photo : rien à stocker ni à modérer.
alter table public.profiles add column avatar text not null default 'flamme-braise'
  check (avatar ~ '^(flamme|epee|bouclier|marteau|montagne|eclair|etoile|lune)-(braise|laiton|mousse|ciel)$');

create function public.set_avatar(p_avatar text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.require_user();
begin
  update public.profiles set avatar = p_avatar where id = v_me;
end $$;
revoke execute on function public.set_avatar(text) from public, anon;
grant execute on function public.set_avatar(text) to authenticated;

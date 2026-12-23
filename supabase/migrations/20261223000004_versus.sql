-- RYZELFit, étape 5 (première partie) : versus à deux.
-- Le score ne bouge qu'à la validation d'une preuve, côté serveur.
-- Ordre des verrous partout : le défi d'abord, ses preuves ensuite.

create type public.versus_mode as enum ('brut', 'equitable');
create type public.versus_statut as enum ('propose', 'en_cours', 'termine', 'refuse', 'annule');

-- Objectif d'une journée par niveau. Un exercice absent d'ici n'est pas jouable en versus.
create table public.exercise_goals (
  exercise_id text not null references public.exercises (id),
  level public.niveau not null,
  daily smallint not null check (daily > 0),
  primary key (exercise_id, level)
);
insert into public.exercise_goals (exercise_id, level, daily)
select g.id, l.level, l.daily from (values
  ('squats', 20, 45, 100), ('squats_sautes', 10, 30, 60), ('pompes_genoux', 12, 30, 60),
  ('pompes', 8, 36, 80), ('pompes_declinees', 5, 20, 60), ('gainage', 40, 120, 240),
  ('gainage_lateral', 30, 75, 160), ('fentes', 16, 36, 80), ('montees_genoux', 20, 90, 160),
  ('mountain_climbers', 20, 60, 160), ('burpees', 5, 18, 48), ('marche', 20, 30, 45), ('course', 10, 20, 35)
) as g (id, d, i, a)
cross join lateral (values
  ('debutant'::public.niveau, g.d), ('intermediaire'::public.niveau, g.i), ('avance'::public.niveau, g.a)
) as l (level, daily);

create table public.challenges (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references public.profiles (id) on delete cascade,
  exercise_id text not null references public.exercises (id),
  mode public.versus_mode not null,
  days smallint not null check (days in (1, 3, 7)),
  stake text check (char_length(stake) between 1 and 120),
  status public.versus_statut not null default 'propose',
  winner_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  starts_at timestamptz,
  ends_at timestamptz
);
create index challenges_open on public.challenges (status, ends_at) where status in ('propose', 'en_cours');

create table public.challenge_members (
  challenge_id uuid not null references public.challenges (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  -- Figé à la proposition : changer de niveau ensuite ne change pas l'objectif.
  goal integer not null check (goal > 0),
  total integer not null default 0,
  percent numeric generated always as (least(150, total * 100.0 / goal)) stored,
  primary key (challenge_id, user_id)
);
create index challenge_members_user on public.challenge_members (user_id);

create table public.challenge_proofs (
  id uuid primary key default gen_random_uuid(),
  challenge_id uuid not null references public.challenges (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  reviewer_id uuid not null references public.profiles (id) on delete cascade,
  path text not null unique,
  reported integer not null check (reported > 0),
  gesture text not null,
  status public.preuve_statut not null default 'en_attente',
  reaction text check (char_length(reaction) <= 8),
  auto_validated boolean not null default false,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  purged_at timestamptz,
  check (user_id <> reviewer_id)
);
create index challenge_proofs_challenge on public.challenge_proofs (challenge_id, user_id);
create index challenge_proofs_reviewer on public.challenge_proofs (reviewer_id, status);
create index challenge_proofs_pending on public.challenge_proofs (created_at) where status = 'en_attente';

alter table public.xp_events drop constraint xp_events_reason_check;
alter table public.xp_events add constraint xp_events_reason_check check (reason in ('quete', 'journee', 'versus'));

-- ───────────── Fonctions internes ─────────────

create function private.in_challenge(p_challenge uuid, p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.challenge_members where challenge_id = p_challenge and user_id = p_user);
$$;

-- Clôt un versus arrivé à terme, une fois toutes ses preuves jugées.
create function private.settle_challenge(p_challenge uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_challenge public.challenges; v_winner uuid;
begin
  select * into v_challenge from public.challenges where id = p_challenge for update;
  if not found or v_challenge.status <> 'en_cours' or v_challenge.ends_at > now() then return; end if;
  if exists (select 1 from public.challenge_proofs where challenge_id = p_challenge and status = 'en_attente') then return; end if;

  -- Égalité ou aucun effort : pas de vainqueur, pas d'XP.
  with scores as (
    select user_id, case v_challenge.mode when 'brut' then total else percent end as score
    from public.challenge_members where challenge_id = p_challenge
  )
  select s.user_id into v_winner from scores s
    where s.score > 0 and not exists (select 1 from scores o where o.user_id <> s.user_id and o.score >= s.score);

  update public.challenges set status = 'termine', winner_id = v_winner where id = p_challenge;
  if v_winner is not null then
    insert into public.xp_events (user_id, amount, reason, source_key)
      values (v_winner, 50, 'versus', p_challenge::text) on conflict do nothing;
  end if;
end $$;

create function private.validate_versus_proof(p_proof uuid, p_auto boolean, p_reaction text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_proof public.challenge_proofs;
begin
  perform 1 from public.challenges c join public.challenge_proofs p on p.challenge_id = c.id
    where p.id = p_proof for update of c;
  update public.challenge_proofs
    set status = 'validee', auto_validated = p_auto, reaction = p_reaction, reviewed_at = now()
    where id = p_proof and status = 'en_attente' returning * into v_proof;
  if not found then return; end if;
  update public.challenge_members set total = total + v_proof.reported
    where challenge_id = v_proof.challenge_id and user_id = v_proof.user_id;
end $$;

-- Preuves sans réponse depuis 24 h, propositions oubliées, versus finis.
-- p_user null : tous les joueurs (tâche de nuit).
create function private.settle_versus(p_user uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_count integer := 0;
begin
  for v_id in select id from public.challenge_proofs
    where status = 'en_attente' and created_at < now() - interval '24 hours'
      and (p_user is null or p_user in (user_id, reviewer_id))
    order by challenge_id, created_at
  loop perform private.validate_versus_proof(v_id, true, null); v_count := v_count + 1; end loop;

  update public.challenges c set status = 'annule'
    where c.status = 'propose' and c.created_at < now() - interval '48 hours'
      and (p_user is null or private.in_challenge(c.id, p_user));

  for v_id in select c.id from public.challenges c
    where c.status = 'en_cours' and c.ends_at <= now()
      and (p_user is null or private.in_challenge(c.id, p_user))
    order by c.id
  loop perform private.settle_challenge(v_id); end loop;
  return v_count;
end $$;

-- ───────────── Actions du joueur ─────────────

create function public.refresh_versus() returns void
language plpgsql security definer set search_path = '' as $$
begin perform private.settle_versus(private.require_user()); end $$;

create function public.propose_versus(
  p_opponent uuid, p_exercise text, p_mode public.versus_mode, p_days smallint, p_stake text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.require_user(); v_id uuid;
begin
  if p_opponent is null or not private.are_friends(v_me, p_opponent) then
    raise exception 'Tu ne peux défier qu''un allié.';
  end if;
  if (select count(*) from public.profiles where id in (v_me, p_opponent) and onboarded_at is not null) <> 2 then
    raise exception 'Ton allié n''a pas encore terminé son inscription.';
  end if;
  if not exists (select 1 from public.exercise_goals where exercise_id = p_exercise) then
    raise exception 'Cet exercice n''est pas disponible en versus.';
  end if;
  if p_days is null or p_days not in (1, 3, 7) then raise exception 'Choisis une durée : 1, 3 ou 7 jours.'; end if;
  if char_length(trim(p_stake)) > 120 then raise exception 'Le gage doit tenir en 120 caractères.'; end if;

  -- Un seul versus ouvert par duo : c'est aussi ce qui limite l'XP à +50 par jour et par duo.
  perform pg_advisory_xact_lock(hashtextextended(least(v_me, p_opponent)::text || greatest(v_me, p_opponent)::text, 0));
  perform private.settle_versus(v_me);
  if exists (select 1 from public.challenges c where c.status in ('propose', 'en_cours')
      and private.in_challenge(c.id, v_me) and private.in_challenge(c.id, p_opponent)) then
    raise exception 'Vous avez déjà un versus ouvert ensemble. Terminez-le d''abord.';
  end if;

  insert into public.challenges (created_by, exercise_id, mode, days, stake)
    values (v_me, p_exercise, p_mode, p_days, nullif(trim(p_stake), '')) returning id into v_id;
  -- Une semaine compte cinq jours d'effort : deux jours de repos sont laissés.
  insert into public.challenge_members (challenge_id, user_id, goal)
    select v_id, p.id, g.daily * least(p_days, 5)
    from public.profiles p join public.exercise_goals g on g.level = p.level and g.exercise_id = p_exercise
    where p.id in (v_me, p_opponent);
  return v_id;
end $$;

-- L'adversaire accepte tout (exercice, durée, gage) ou refuse. Le chrono part à l'acceptation.
create function public.answer_versus(p_challenge uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.require_user(); v_challenge public.challenges;
begin
  select * into v_challenge from public.challenges where id = p_challenge for update;
  if not found or not private.in_challenge(p_challenge, v_me) or v_challenge.created_by = v_me then
    raise exception 'Défi introuvable.';
  end if;
  if v_challenge.status <> 'propose' or v_challenge.created_at < now() - interval '48 hours' then
    raise exception 'Ce défi n''attend plus de réponse.';
  end if;
  if not coalesce(p_accept, false) then
    update public.challenges set status = 'refuse' where id = p_challenge;
    return;
  end if;
  if not private.are_friends(v_me, v_challenge.created_by) then raise exception 'Vous n''êtes plus alliés.'; end if;
  update public.challenges
    set status = 'en_cours', starts_at = now(), ends_at = now() + make_interval(hours => 24 * v_challenge.days)
    where id = p_challenge;
end $$;

create function public.cancel_versus(p_challenge uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.require_user();
begin
  update public.challenges set status = 'annule'
    where id = p_challenge and created_by = v_me and status = 'propose';
  if not found then raise exception 'Ce défi ne peut plus être annulé.'; end if;
end $$;

create function public.submit_versus_proof(p_challenge uuid, p_path text, p_reported integer) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := private.require_user(); v_challenge public.challenges;
  v_rival uuid; v_unit public.unite; v_max integer; v_id uuid;
begin
  select * into v_challenge from public.challenges where id = p_challenge for update;
  if not found or not private.in_challenge(p_challenge, v_me) then raise exception 'Défi introuvable.'; end if;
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

create function public.review_versus_proof(p_proof uuid, p_accept boolean, p_reaction text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.require_user(); v_challenge uuid;
begin
  select challenge_id into v_challenge from public.challenge_proofs where id = p_proof and reviewer_id = v_me;
  perform 1 from public.challenges where id = v_challenge for update;
  perform 1 from public.challenge_proofs where id = p_proof and reviewer_id = v_me and status = 'en_attente' for update;
  if not found then raise exception 'Cette preuve a déjà été jugée.'; end if;
  if p_accept then
    perform private.validate_versus_proof(p_proof, false, p_reaction);
  else
    update public.challenge_proofs set status = 'refusee', reaction = p_reaction, reviewed_at = now() where id = p_proof;
  end if;
  perform private.settle_challenge(v_challenge);
end $$;

-- Tâche de nuit : règle aussi les versus.
create or replace function public.settle_expired_proofs() returns integer
language plpgsql security definer set search_path = '' as $$
declare v_proof uuid; v_count integer := 0;
begin
  for v_proof in select id from public.proofs
    where status = 'en_attente' and created_at < now() - interval '24 hours'
  loop perform private.validate_proof(v_proof, true, null); v_count := v_count + 1; end loop;
  return v_count + private.settle_versus(null);
end $$;

-- ───────────── Droits et RLS ─────────────

revoke all on public.exercise_goals, public.challenges, public.challenge_members, public.challenge_proofs from anon, authenticated;
grant select on public.exercise_goals, public.challenges, public.challenge_members, public.challenge_proofs to authenticated;
grant all on public.exercise_goals, public.challenges, public.challenge_members, public.challenge_proofs to service_role;

revoke execute on function private.in_challenge(uuid, uuid), private.settle_challenge(uuid),
  private.validate_versus_proof(uuid, boolean, text), private.settle_versus(uuid) from public, anon, authenticated;
grant execute on function private.in_challenge(uuid, uuid) to authenticated;
revoke execute on function public.refresh_versus(),
  public.propose_versus(uuid, text, public.versus_mode, smallint, text), public.answer_versus(uuid, boolean),
  public.cancel_versus(uuid), public.submit_versus_proof(uuid, text, integer),
  public.review_versus_proof(uuid, boolean, text) from public, anon;
grant execute on function public.refresh_versus(),
  public.propose_versus(uuid, text, public.versus_mode, smallint, text), public.answer_versus(uuid, boolean),
  public.cancel_versus(uuid), public.submit_versus_proof(uuid, text, integer),
  public.review_versus_proof(uuid, boolean, text) to authenticated;

alter table public.exercise_goals enable row level security;
alter table public.challenges enable row level security;
alter table public.challenge_members enable row level security;
alter table public.challenge_proofs enable row level security;

create policy "objectifs" on public.exercise_goals for select to authenticated using (true);
create policy "participants" on public.challenges for select to authenticated
  using (private.in_challenge(id, (select auth.uid())));
create policy "participants" on public.challenge_members for select to authenticated
  using (private.in_challenge(challenge_id, (select auth.uid())));
create policy "auteur et adversaire" on public.challenge_proofs for select to authenticated
  using ((select auth.uid()) in (user_id, reviewer_id));

create policy "preuves : adversaire du versus" on storage.objects for select to authenticated
  using (bucket_id = 'preuves' and exists (
    select 1 from public.challenge_proofs p where p.path = objects.name and p.reviewer_id = (select auth.uid())
  ));

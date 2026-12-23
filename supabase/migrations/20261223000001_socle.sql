-- Braise, étapes 1 et 2 : comptes, amis, quêtes, preuves vidéo, XP.
-- Principe : le client lit les tables (filtrées par RLS) et n'écrit que par les
-- fonctions ci-dessous. Personne ne peut donc s'attribuer d'XP.

create schema if not exists private;
grant usage on schema private to authenticated;

create type public.niveau as enum ('debutant', 'intermediaire', 'avance');
create type public.unite as enum ('reps', 'secondes', 'minutes');
create type public.quete_statut as enum ('a_faire', 'en_attente', 'validee', 'refusee');
create type public.quete_source as enum ('programme', 'perso', 'ami');
create type public.preuve_statut as enum ('en_attente', 'validee', 'refusee');

-- ───────────── Tables ─────────────

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text check (username ~ '^[A-Za-zÀ-ÖØ-öø-ÿ0-9_ -]{2,20}$'),
  level public.niveau not null default 'debutant',
  timezone text not null default 'Africa/Lome',
  xp integer not null default 0,
  onboarded_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index profiles_username_unique on public.profiles (lower(username));

-- Réponses au questionnaire : visibles du joueur seul.
create table public.fitness_profiles (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  objective text not null check (objective in ('forme', 'force', 'poids', 'endurance')),
  equipment text not null check (equipment in ('aucun', 'elastiques', 'halteres', 'salle')),
  days_per_week smallint not null check (days_per_week between 2 and 6),
  discomfort text check (char_length(discomfort) <= 300),
  updated_at timestamptz not null default now()
);

create table public.invites (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  code text not null unique default replace(gen_random_uuid()::text, '-', '')
);

create table public.friendships (
  user_a uuid not null references public.profiles (id) on delete cascade,
  user_b uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_a, user_b),
  check (user_a < user_b)
);
create index friendships_b on public.friendships (user_b);

create table public.exercises (
  id text primary key,
  name text not null,
  unit public.unite not null,
  instruction text not null
);

-- Programme type par niveau : utilisé avant le coach IA, puis comme secours.
create table public.program_templates (
  level public.niveau not null,
  day smallint not null check (day between 1 and 7),
  position smallint not null check (position between 1 and 3),
  exercise_id text not null references public.exercises (id),
  sets smallint not null check (sets between 1 and 6),
  target smallint not null check (target > 0),
  primary key (level, day, position)
);

create table public.quests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_by uuid references public.profiles (id) on delete set null,
  source public.quete_source not null,
  position smallint,
  title text not null check (char_length(title) between 2 and 60),
  instruction text check (char_length(instruction) <= 300),
  sets smallint not null check (sets between 1 and 10),
  target smallint not null check (target between 1 and 500),
  unit public.unite not null,
  xp smallint not null check (xp in (10, 20, 30)),
  quest_date date not null,
  status public.quete_statut not null default 'a_faire',
  created_at timestamptz not null default now()
);
create unique index quests_programme_unique
  on public.quests (user_id, quest_date, position) where source = 'programme';
create index quests_user_date on public.quests (user_id, quest_date);

create table public.proofs (
  id uuid primary key default gen_random_uuid(),
  quest_id uuid not null references public.quests (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  reviewer_id uuid not null references public.profiles (id) on delete cascade,
  attempt smallint not null check (attempt in (1, 2)),
  path text not null unique,
  reported integer not null check (reported between 1 and 10000),
  gesture text not null,
  status public.preuve_statut not null default 'en_attente',
  reaction text check (char_length(reaction) <= 8),
  auto_validated boolean not null default false,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  purged_at timestamptz,
  unique (quest_id, attempt),
  check (user_id <> reviewer_id)
);
create index proofs_reviewer on public.proofs (reviewer_id, status);
create index proofs_pending on public.proofs (created_at) where status = 'en_attente';

-- Journal d'XP : la contrainte d'unicité empêche de compter deux fois.
create table public.xp_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  amount integer not null check (amount > 0),
  reason text not null check (reason in ('quete', 'journee')),
  source_key text not null,
  created_at timestamptz not null default now(),
  unique (user_id, reason, source_key)
);

-- ───────────── Fonctions internes ─────────────

create function private.are_friends(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.friendships
    where user_a = least(a, b) and user_b = greatest(a, b)
  );
$$;

create function private.today(p_user uuid) returns date
language sql stable security definer set search_path = '' as $$
  select (now() at time zone timezone)::date from public.profiles where id = p_user;
$$;

create function private.require_user() returns uuid
language plpgsql stable set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Connecte-toi pour continuer.'; end if;
  return auth.uid();
end $$;

create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id) values (new.id);
  insert into public.invites (user_id) values (new.id);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

create function private.apply_xp() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set xp = xp + new.amount where id = new.user_id;
  return new;
end $$;
create trigger on_xp_event after insert on public.xp_events
  for each row execute function private.apply_xp();

create function private.gesture(d date) returns text
language sql immutable set search_path = '' as $$
  select (array[
    'Deux doigts levés', 'Poing sur le cœur', 'Bras croisés', 'Pouce vers le haut',
    'Main sur la tête', 'Salut militaire', 'Trois doigts levés', 'Mains en triangle',
    'Doigt sur le nez', 'Les deux poings en l''air', 'Main ouverte devant toi'
  ])[1 + (d - date '2026-01-01') % 11];
$$;

-- Valide une preuve, crédite la quête puis la journée complète.
create function private.validate_proof(p_proof uuid, p_auto boolean, p_reaction text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_proof public.proofs; v_quest public.quests;
begin
  update public.proofs
    set status = 'validee', auto_validated = p_auto, reaction = p_reaction, reviewed_at = now()
    where id = p_proof and status = 'en_attente'
    returning * into v_proof;
  if not found then return; end if;

  update public.quests set status = 'validee' where id = v_proof.quest_id returning * into v_quest;

  insert into public.xp_events (user_id, amount, reason, source_key)
    values (v_quest.user_id, v_quest.xp, 'quete', v_quest.id::text)
    on conflict do nothing;

  if v_quest.source = 'programme' and (
    select count(*) from public.quests
    where user_id = v_quest.user_id and quest_date = v_quest.quest_date
      and source = 'programme' and status = 'validee'
  ) = 3 then
    insert into public.xp_events (user_id, amount, reason, source_key)
      values (v_quest.user_id, 20, 'journee', v_quest.quest_date::text)
      on conflict do nothing;
  end if;
end $$;

-- ───────────── Actions du joueur ─────────────

create function public.complete_onboarding(
  p_username text, p_level public.niveau, p_timezone text,
  p_objective text, p_equipment text, p_days smallint, p_discomfort text
) returns void
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.require_user();
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = p_timezone) then
    p_timezone := 'Africa/Lome';
  end if;
  if exists (select 1 from public.profiles where lower(username) = lower(trim(p_username)) and id <> v_me) then
    raise exception 'Ce pseudo est déjà pris.';
  end if;
  update public.profiles
    set username = trim(p_username), level = p_level, timezone = p_timezone,
        onboarded_at = coalesce(onboarded_at, now())
    where id = v_me;
  insert into public.fitness_profiles (user_id, objective, equipment, days_per_week, discomfort)
    values (v_me, p_objective, p_equipment, p_days, nullif(trim(p_discomfort), ''))
    on conflict (user_id) do update set
      objective = excluded.objective, equipment = excluded.equipment,
      days_per_week = excluded.days_per_week, discomfort = excluded.discomfort, updated_at = now();
end $$;

-- Lecture minimale d'une invitation : le pseudo de l'hôte, rien d'autre.
create function public.peek_invite(p_code text) returns text
language sql stable security definer set search_path = '' as $$
  select p.username from public.invites i join public.profiles p on p.id = i.user_id
  where i.code = p_code and p.onboarded_at is not null;
$$;

create function public.accept_invite(p_code text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.require_user(); v_host uuid;
begin
  select user_id into v_host from public.invites where code = p_code;
  if v_host is null then raise exception 'Ce lien d''invitation n''est plus valable.'; end if;
  if v_host = v_me then raise exception 'C''est ton propre lien : envoie-le à un ami.'; end if;
  insert into public.friendships (user_a, user_b)
    values (least(v_me, v_host), greatest(v_me, v_host)) on conflict do nothing;
end $$;

create function public.renew_invite() returns text
language sql security definer set search_path = '' as $$
  update public.invites set code = replace(gen_random_uuid()::text, '-', '')
  where user_id = private.require_user() returning code;
$$;

create function public.remove_friend(p_friend uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.friendships
  where user_a = least(private.require_user(), p_friend) and user_b = greatest(private.require_user(), p_friend);
$$;

-- Ouvre la journée : crée les quêtes du programme si besoin, règle les preuves
-- sans réponse depuis 24 h, renvoie la date et le geste du jour.
create function public.open_day() returns table (today date, gesture text, program_day smallint)
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := private.require_user(); v_profile public.profiles;
  v_today date; v_day smallint; v_proof uuid;
begin
  select * into v_profile from public.profiles where id = v_me;
  if v_profile.onboarded_at is null then raise exception 'Termine d''abord ton inscription.'; end if;
  v_today := private.today(v_me);
  v_day := (greatest(v_today - (v_profile.onboarded_at at time zone v_profile.timezone)::date, 0) % 7 + 1)::smallint;

  insert into public.quests (user_id, source, position, title, instruction, sets, target, unit, xp, quest_date)
    select v_me, 'programme', t.position, e.name, e.instruction, t.sets, t.target, e.unit,
      case t.level when 'debutant' then 10 when 'intermediaire' then 20 else 30 end, v_today
    from public.program_templates t join public.exercises e on e.id = t.exercise_id
    where t.level = v_profile.level and t.day = v_day
      -- Changer de niveau en cours de journée ne mélange pas deux programmes.
      and not exists (select 1 from public.quests q
        where q.user_id = v_me and q.quest_date = v_today and q.source = 'programme')
    on conflict do nothing;

  for v_proof in select id from public.proofs
    where status = 'en_attente' and created_at < now() - interval '24 hours'
      and (user_id = v_me or reviewer_id = v_me)
  loop perform private.validate_proof(v_proof, true, null); end loop;

  return query select v_today, private.gesture(v_today), v_day;
end $$;

-- Quête personnalisée, pour soi et/ou des amis, sur une ou plusieurs dates.
create function public.create_quests(
  p_for uuid[], p_title text, p_sets smallint, p_target smallint,
  p_unit public.unite, p_level public.niveau, p_dates date[]
) returns integer
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.require_user(); v_user uuid; v_date date; v_count integer := 0;
begin
  if coalesce(cardinality(p_for), 0) not between 1 and 10 then raise exception 'Choisis au moins un joueur.'; end if;
  if coalesce(cardinality(p_dates), 0) not between 1 and 31 then raise exception 'Choisis entre 1 et 31 dates.'; end if;
  foreach v_user in array p_for loop
    if v_user <> v_me and not private.are_friends(v_me, v_user) then
      raise exception 'Tu ne peux créer une quête que pour toi ou un ami.';
    end if;
    foreach v_date in array p_dates loop
      if v_date < private.today(v_user) or v_date > private.today(v_user) + 60 then
        raise exception 'La date doit tomber dans les 60 prochains jours.';
      end if;
      if (select count(*) from public.quests
          where user_id = v_user and quest_date = v_date and source <> 'programme') >= 5 then
        raise exception 'Cinq quêtes personnalisées au maximum par jour et par joueur.';
      end if;
      insert into public.quests (user_id, created_by, source, title, sets, target, unit, xp, quest_date)
        values (v_user, v_me, case when v_user = v_me then 'perso' else 'ami' end::public.quete_source,
          trim(p_title), p_sets, p_target, p_unit,
          case p_level when 'debutant' then 10 when 'intermediaire' then 20 else 30 end, v_date);
      v_count := v_count + 1;
    end loop;
  end loop;
  return v_count;
end $$;

-- Le joueur retire une quête personnalisée non commencée ; un ami peut retirer celle qu'il a envoyée.
create function public.delete_quest(p_quest uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.require_user();
begin
  delete from public.quests where id = p_quest and source <> 'programme'
    and status = 'a_faire' and (user_id = v_me or created_by = v_me);
  if not found then raise exception 'Cette quête ne peut plus être retirée.'; end if;
end $$;

create function public.submit_proof(p_quest uuid, p_path text, p_reported integer, p_reviewer uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := private.require_user(); v_quest public.quests;
  v_attempts integer; v_today date := private.today(v_me); v_id uuid;
begin
  select * into v_quest from public.quests where id = p_quest and user_id = v_me for update;
  if not found then raise exception 'Quête introuvable.'; end if;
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

create function public.review_proof(p_proof uuid, p_accept boolean, p_reaction text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.require_user(); v_quest uuid;
begin
  perform 1 from public.proofs where id = p_proof and reviewer_id = v_me and status = 'en_attente' for update;
  if not found then raise exception 'Cette preuve a déjà été jugée.'; end if;
  if p_accept then
    perform private.validate_proof(p_proof, false, p_reaction);
  else
    update public.proofs set status = 'refusee', reaction = p_reaction, reviewed_at = now()
      where id = p_proof returning quest_id into v_quest;
    update public.quests set status = 'refusee' where id = v_quest;
  end if;
end $$;

-- Tâche de nuit (clé de service uniquement) : règle toutes les preuves en retard.
create function public.settle_expired_proofs() returns integer
language plpgsql security definer set search_path = '' as $$
declare v_proof uuid; v_count integer := 0;
begin
  for v_proof in select id from public.proofs
    where status = 'en_attente' and created_at < now() - interval '24 hours'
  loop perform private.validate_proof(v_proof, true, null); v_count := v_count + 1; end loop;
  return v_count;
end $$;

-- ───────────── Droits et RLS ─────────────

revoke all on all tables in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;
revoke execute on all functions in schema private from public, anon, authenticated;

grant usage on schema public to anon, authenticated, service_role;
grant select on public.profiles, public.fitness_profiles, public.invites, public.friendships,
  public.exercises, public.program_templates, public.quests, public.proofs, public.xp_events to authenticated;
grant all on all tables in schema public to service_role;
grant execute on function private.are_friends(uuid, uuid) to authenticated;
grant execute on function
  public.complete_onboarding(text, public.niveau, text, text, text, smallint, text),
  public.accept_invite(text), public.renew_invite(), public.remove_friend(uuid), public.open_day(),
  public.create_quests(uuid[], text, smallint, smallint, public.unite, public.niveau, date[]),
  public.delete_quest(uuid), public.submit_proof(uuid, text, integer, uuid),
  public.review_proof(uuid, boolean, text) to authenticated;
grant execute on function public.peek_invite(text) to anon, authenticated;
grant execute on function public.settle_expired_proofs() to service_role;

alter table public.profiles enable row level security;
alter table public.fitness_profiles enable row level security;
alter table public.invites enable row level security;
alter table public.friendships enable row level security;
alter table public.exercises enable row level security;
alter table public.program_templates enable row level security;
alter table public.quests enable row level security;
alter table public.proofs enable row level security;
alter table public.xp_events enable row level security;

create policy "soi et ses amis" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or private.are_friends(id, (select auth.uid())));
create policy "soi" on public.fitness_profiles for select to authenticated using (user_id = (select auth.uid()));
create policy "soi" on public.invites for select to authenticated using (user_id = (select auth.uid()));
create policy "ses amitiés" on public.friendships for select to authenticated
  using ((select auth.uid()) in (user_a, user_b));
create policy "catalogue" on public.exercises for select to authenticated using (true);
create policy "programmes types" on public.program_templates for select to authenticated using (true);
-- Le validateur garde accès à la quête même si l'amitié prend fin entre-temps.
create policy "soi, ses amis, son validateur" on public.quests for select to authenticated
  using (user_id = (select auth.uid()) or private.are_friends(user_id, (select auth.uid()))
    or exists (select 1 from public.proofs p where p.quest_id = quests.id and p.reviewer_id = (select auth.uid())));
create policy "auteur et validateur" on public.proofs for select to authenticated
  using ((select auth.uid()) in (user_id, reviewer_id));
create policy "soi" on public.xp_events for select to authenticated using (user_id = (select auth.uid()));

-- ───────────── Stockage des vidéos ─────────────

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('preuves', 'preuves', false, 12582912, array['video/mp4', 'video/webm'])
  on conflict (id) do nothing;

create policy "preuves : déposer dans son dossier" on storage.objects for insert to authenticated
  with check (bucket_id = 'preuves' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "preuves : auteur et validateur" on storage.objects for select to authenticated
  using (bucket_id = 'preuves' and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or exists (select 1 from public.proofs p where p.path = objects.name and p.reviewer_id = (select auth.uid()))
  ));

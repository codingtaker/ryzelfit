-- RYZELFit, étape 4 : coach IA.
-- L'IA propose, la base décide : coach_save() refuse tout exercice hors catalogue,
-- tout volume hors limites et toute semaine sans repos. Le programme type reste en secours.

-- ───────────── Catalogue ─────────────

alter table public.exercises add column equipment text not null default 'aucun'
  check (equipment in ('aucun', 'elastiques', 'halteres', 'salle'));

insert into public.exercises (id, name, unit, instruction, equipment) values
  ('tirage_elastique', 'Tirage à l''élastique', 'reps', 'Élastique fixé devant toi, tire les coudes vers l''arrière, dos droit.', 'elastiques'),
  ('squats_elastique', 'Squats avec élastique', 'reps', 'Élastique sous les pieds et tenu aux épaules, descends talons au sol.', 'elastiques'),
  ('rowing_halteres', 'Rowing aux haltères', 'reps', 'Buste penché, dos plat, tire les haltères vers les hanches.', 'halteres'),
  ('developpe_halteres', 'Développé épaules', 'reps', 'Pousse les haltères au-dessus de la tête sans cambrer le dos.', 'halteres'),
  ('squats_goblet', 'Squats goblet', 'reps', 'Un haltère contre la poitrine, descends talons au sol, dos droit.', 'halteres'),
  ('velo', 'Vélo en salle', 'minutes', 'Une allure régulière où tu peux encore parler.', 'salle'),
  ('rameur', 'Rameur', 'minutes', 'Pousse avec les jambes, puis tire la poignée vers le ventre.', 'salle');

-- Un couple absent d'ici est interdit au coach pour ce niveau.
create table public.exercise_limits (
  exercise_id text not null references public.exercises (id),
  level public.niveau not null,
  max_sets smallint not null check (max_sets between 1 and 6),
  min_target smallint not null check (min_target > 0),
  max_target smallint not null,
  primary key (exercise_id, level),
  check (max_target >= min_target)
);
insert into public.exercise_limits (level, exercise_id, max_sets, min_target, max_target) values
  ('debutant', 'squats', 3, 6, 15), ('debutant', 'pompes_genoux', 3, 4, 12), ('debutant', 'pompes', 3, 3, 8),
  ('debutant', 'gainage', 3, 10, 40), ('debutant', 'gainage_lateral', 2, 10, 25), ('debutant', 'fentes', 3, 6, 14),
  ('debutant', 'montees_genoux', 3, 10, 30), ('debutant', 'marche', 1, 10, 30), ('debutant', 'course', 1, 5, 12),
  ('debutant', 'etirements', 1, 5, 10), ('debutant', 'tirage_elastique', 3, 6, 15), ('debutant', 'squats_elastique', 3, 6, 12),
  ('debutant', 'rowing_halteres', 3, 6, 12), ('debutant', 'developpe_halteres', 3, 6, 10), ('debutant', 'squats_goblet', 3, 6, 12),
  ('debutant', 'velo', 1, 8, 20), ('debutant', 'rameur', 1, 5, 12),

  ('intermediaire', 'squats', 4, 10, 25), ('intermediaire', 'squats_sautes', 4, 6, 15), ('intermediaire', 'pompes_genoux', 4, 10, 25),
  ('intermediaire', 'pompes', 4, 6, 18), ('intermediaire', 'pompes_declinees', 3, 5, 12), ('intermediaire', 'gainage', 4, 20, 60),
  ('intermediaire', 'gainage_lateral', 3, 15, 45), ('intermediaire', 'fentes', 4, 10, 20), ('intermediaire', 'montees_genoux', 4, 20, 50),
  ('intermediaire', 'mountain_climbers', 4, 10, 35), ('intermediaire', 'burpees', 3, 4, 10), ('intermediaire', 'marche', 1, 20, 45),
  ('intermediaire', 'course', 1, 10, 30), ('intermediaire', 'etirements', 1, 5, 15), ('intermediaire', 'tirage_elastique', 4, 10, 20),
  ('intermediaire', 'squats_elastique', 4, 8, 20), ('intermediaire', 'rowing_halteres', 4, 8, 15), ('intermediaire', 'developpe_halteres', 4, 6, 14),
  ('intermediaire', 'squats_goblet', 4, 8, 18), ('intermediaire', 'velo', 1, 15, 35), ('intermediaire', 'rameur', 1, 8, 20),

  ('avance', 'squats', 5, 15, 40), ('avance', 'squats_sautes', 5, 10, 25), ('avance', 'pompes', 5, 12, 30),
  ('avance', 'pompes_declinees', 5, 8, 22), ('avance', 'gainage', 4, 40, 120), ('avance', 'gainage_lateral', 4, 25, 70),
  ('avance', 'fentes', 5, 14, 30), ('avance', 'montees_genoux', 5, 30, 80), ('avance', 'mountain_climbers', 5, 25, 60),
  ('avance', 'burpees', 5, 8, 18), ('avance', 'marche', 1, 30, 60), ('avance', 'course', 1, 20, 50),
  ('avance', 'etirements', 1, 5, 20), ('avance', 'tirage_elastique', 5, 12, 25), ('avance', 'squats_elastique', 5, 12, 25),
  ('avance', 'rowing_halteres', 5, 8, 18), ('avance', 'developpe_halteres', 5, 8, 16), ('avance', 'squats_goblet', 5, 10, 25),
  ('avance', 'velo', 1, 20, 50), ('avance', 'rameur', 1, 12, 35);

-- ───────────── Programmes ─────────────

-- Accord explicite : sans lui, rien n'est envoyé au service d'IA.
alter table public.fitness_profiles add column coach_enabled boolean not null default false;

create table public.programs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  starts_on date not null,
  origin text not null default 'type' check (origin in ('ia', 'type')),
  message text check (char_length(message) <= 240),
  feeling text check (feeling in ('facile', 'correct', 'dur')),
  created_at timestamptz not null default now(),
  unique (user_id, starts_on)
);
-- Un jour sans ligne est un jour de repos.
create table public.program_items (
  program_id uuid not null references public.programs (id) on delete cascade,
  day smallint not null check (day between 1 and 7),
  position smallint not null check (position between 1 and 3),
  exercise_id text not null references public.exercises (id),
  sets smallint not null check (sets between 1 and 6),
  target smallint not null check (target > 0),
  rest_seconds smallint not null default 60 check (rest_seconds between 0 and 180),
  primary key (program_id, day, position),
  unique (program_id, day, exercise_id)
);
-- Douleurs signalées : visibles du joueur seul.
create table public.exercise_pains (
  user_id uuid not null references public.profiles (id) on delete cascade,
  exercise_id text not null references public.exercises (id),
  created_at timestamptz not null default now(),
  primary key (user_id, exercise_id)
);
-- Un appel à l'IA par joueur et par semaine, réservé avant l'appel.
create table public.coach_calls (
  user_id uuid not null references public.profiles (id) on delete cascade,
  starts_on date not null,
  status text not null default 'en_cours' check (status in ('en_cours', 'reussi', 'echec')),
  created_at timestamptz not null default now(),
  primary key (user_id, starts_on)
);

alter table public.quests add column exercise_id text references public.exercises (id);
alter table public.quests add column rest_seconds smallint;
update public.quests q set exercise_id = e.id from public.exercises e where q.source = 'programme' and q.title = e.name;

-- ───────────── Fonctions internes ─────────────

-- Début de la semaine de programme qui contient d. Les semaines suivent le dernier
-- programme connu : changer de fuseau horaire ne les décale pas.
create function private.week_start(p_user uuid, d date) returns date
language sql stable security definer set search_path = '' as $$
  select a.anchor + 7 * (greatest(d - a.anchor, 0) / 7) from (
    select coalesce(
      (select max(starts_on) from public.programs where user_id = p_user and starts_on <= d),
      private.start_day(p_user)) as anchor
  ) a;
$$;

-- Repos prévus depuis l'inscription. Avant le coach, c'étaient les jours 3 et 7.
create function private.rest_days(p_user uuid) returns date[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(x.d), '{}') from (
    select g::date as d from generate_series(private.start_day(p_user)::timestamp, private.today(p_user)::timestamp, interval '1 day') g
  ) x
  left join lateral (
    select id, starts_on from public.programs
    where user_id = p_user and starts_on <= x.d and starts_on > x.d - 7 order by starts_on desc limit 1
  ) p on true
  where case when p.id is null then (x.d - private.start_day(p_user)) % 7 in (2, 6)
    else not exists (select 1 from public.program_items i where i.program_id = p.id and i.day = x.d - p.starts_on + 1) end;
$$;

-- Remplit des jours avec le programme type du niveau, sans les exercices douloureux.
create function private.fill_type(p_program uuid, p_days integer[]) returns void
language sql security definer set search_path = '' as $$
  insert into public.program_items (program_id, day, position, exercise_id, sets, target, rest_seconds)
  select g.id, u.day, t.position, t.exercise_id, t.sets, t.target, case when t.sets > 1 then 60 else 0 end
  from public.programs g
  join public.profiles p on p.id = g.user_id
  cross join lateral unnest(p_days) with ordinality as u (day, n)
  join public.program_templates t on t.level = p.level and t.day = (array[1, 2, 4, 5, 6])[((u.n - 1) % 5 + 1)::integer]
  where g.id = p_program
    and not exists (select 1 from public.exercise_pains x where x.user_id = g.user_id and x.exercise_id = t.exercise_id);
$$;

-- Programme de la semaine qui contient d, créé depuis le modèle s'il n'existe pas.
create function private.ensure_program(p_user uuid, d date) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_start date; v_id uuid; v_days smallint;
begin
  -- Un seul calcul à la fois par joueur : la page et la tâche de nuit peuvent se croiser.
  perform 1 from public.profiles where id = p_user for update;
  v_start := private.week_start(p_user, d);
  select id into v_id from public.programs where user_id = p_user and starts_on = v_start;
  if found then return v_id; end if;
  select days_per_week into v_days from public.fitness_profiles where user_id = p_user;
  insert into public.programs (user_id, starts_on) values (p_user, v_start) returning id into v_id;
  perform private.fill_type(v_id, case coalesce(v_days, 5)
    when 2 then array[1, 4] when 3 then array[1, 4, 6] when 4 then array[1, 2, 4, 6]
    when 6 then array[1, 2, 3, 4, 5, 6] else array[1, 2, 4, 5, 6] end);
  return v_id;
end $$;

-- Jours encore modifiables : à venir, ou aujourd'hui si ses quêtes ne sont pas affichées.
create function private.open_days(p_program uuid) returns integer[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(n order by n), '{}') from public.programs g, generate_series(1, 7) n
  where g.id = p_program and (g.starts_on + n - 1 > private.today(g.user_id)
    or (g.starts_on + n - 1 = private.today(g.user_id) and not exists (
      select 1 from public.quests q where q.user_id = g.user_id and q.source = 'programme' and q.quest_date = g.starts_on + n - 1)));
$$;

-- Séances que le coach peut encore placer : jamais plus que les jours choisis (6 au maximum),
-- donc toujours au moins un repos.
create function private.sessions_left(p_program uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select least(cardinality(o.days), greatest(0, f.days_per_week - (
    select count(distinct i.day)::integer from public.program_items i where i.program_id = g.id and not i.day = any (o.days))))
  from public.programs g join public.fitness_profiles f on f.user_id = g.user_id
  cross join lateral (select private.open_days(g.id) as days) o where g.id = p_program;
$$;

-- La nuit prépare la semaine du matin qui vient, quel que soit le fuseau.
create function private.coach_day(p_user uuid) returns date
language sql stable security definer set search_path = '' as $$
  select ((now() + interval '4 hours') at time zone timezone)::date from public.profiles where id = p_user;
$$;

create or replace function private.streak(p_user uuid, out current integer, out best integer, out jokers integer, out done_today boolean)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_start date := private.start_day(p_user); v_today date := private.today(p_user);
  v_days date[] := private.active_days(p_user); v_rest date[] := private.rest_days(p_user); d date; v_run integer := 0;
begin
  current := 0; best := 0; jokers := 0; done_today := v_today = any (v_days);
  if v_start is null then return; end if;
  d := v_start;
  while d <= v_today loop
    if d = any (v_days) then
      current := current + 1; v_run := v_run + 1; best := greatest(best, current);
      if v_run % 7 = 0 then jokers := least(jokers + 1, 2); end if;
    elsif d = v_today or d = any (v_rest) then null;
    elsif jokers > 0 and current > 0 then jokers := jokers - 1;
    else current := 0; v_run := 0;
    end if;
    d := d + 1;
  end loop;
end $$;

create or replace function private.duo_streak(a uuid, b uuid) returns integer
language plpgsql stable security definer set search_path = '' as $$
declare
  da date[] := private.active_days(a); db date[] := private.active_days(b);
  ra date[] := private.rest_days(a); rb date[] := private.rest_days(b);
  d date; v_today date := least(private.today(a), private.today(b)); n integer := 0;
begin
  select (created_at at time zone 'UTC')::date into d from public.friendships
    where user_a = least(a, b) and user_b = greatest(a, b);
  if d is null then return 0; end if;
  d := greatest(d, private.start_day(a), private.start_day(b));
  while d <= v_today loop
    if (d = any (da) or d = any (ra)) and (d = any (db) or d = any (rb)) then
      if d = any (da) or d = any (db) then n := n + 1; end if;
    elsif d < v_today then n := 0;
    end if;
    d := d + 1;
  end loop;
  return n;
end $$;
drop function private.is_rest(date, date);

-- Journée complète : toutes les quêtes du programme, même si une douleur en a retiré une.
create or replace function private.validate_proof(p_proof uuid, p_auto boolean, p_reaction text) returns void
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
    select count(*) >= 2 and bool_and(status = 'validee') from public.quests
    where user_id = v_quest.user_id and quest_date = v_quest.quest_date and source = 'programme'
  ) then
    insert into public.xp_events (user_id, amount, reason, source_key)
      values (v_quest.user_id, 20, 'journee', v_quest.quest_date::text)
      on conflict do nothing;
  end if;
end $$;

-- ───────────── Actions du joueur ─────────────

create or replace function public.open_day() returns table (today date, gesture text, program_day smallint)
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := private.require_user(); v_profile public.profiles;
  v_today date; v_day smallint; v_proof uuid; v_program uuid;
begin
  select * into v_profile from public.profiles where id = v_me;
  if v_profile.onboarded_at is null then raise exception 'Termine d''abord ton inscription.'; end if;
  v_today := private.today(v_me);
  v_program := private.ensure_program(v_me, v_today);
  select (v_today - starts_on + 1)::smallint into v_day from public.programs where id = v_program;

  insert into public.quests (user_id, source, position, title, instruction, sets, target, unit, xp, quest_date, exercise_id, rest_seconds)
    select v_me, 'programme', i.position, e.name, e.instruction, i.sets, i.target, e.unit,
      case v_profile.level when 'debutant' then 10 when 'intermediaire' then 20 else 30 end, v_today, e.id, i.rest_seconds
    from public.program_items i join public.exercises e on e.id = i.exercise_id
    where i.program_id = v_program and i.day = v_day
      and not exists (select 1 from public.quests q
        where q.user_id = v_me and q.quest_date = v_today and q.source = 'programme')
    on conflict do nothing;

  for v_proof in select id from public.proofs
    where status = 'en_attente' and created_at < now() - interval '24 hours'
      and (user_id = v_me or reviewer_id = v_me)
  loop perform private.validate_proof(v_proof, true, null); end loop;

  return query select v_today, private.gesture(v_today), v_day;
end $$;

-- Changer de niveau remplace les séances à venir, sans déplacer les repos.
-- Le reste de la fiche compte à partir de la semaine suivante.
create function private.level_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_program uuid; v_days integer[];
begin
  select id into v_program from public.programs
    where user_id = new.id and starts_on = private.week_start(new.id, private.today(new.id));
  if not found then return new; end if;
  select array_agg(distinct day::integer order by day::integer) into v_days from public.program_items
    where program_id = v_program and day = any (private.open_days(v_program));
  if v_days is null then return new; end if;
  delete from public.program_items where program_id = v_program and day = any (v_days);
  perform private.fill_type(v_program, v_days);
  update public.programs set origin = 'type', message = null where id = v_program;
  return new;
end $$;
create trigger on_level_change after update of level on public.profiles
  for each row when (old.level is distinct from new.level) execute function private.level_changed();

create function public.set_coach(p_on boolean) returns void
language sql security definer set search_path = '' as $$
  update public.fitness_profiles set coach_enabled = p_on where user_id = private.require_user();
$$;

create function public.rate_week(p_program uuid, p_feeling text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.programs set feeling = p_feeling where id = p_program and user_id = private.require_user();
  if not found then raise exception 'Programme introuvable.'; end if;
end $$;

-- Retire l'exercice d'aujourd'hui s'il n'est pas commencé, et de la suite du programme.
create function public.report_pain(p_exercise text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.require_user(); v_today date := private.today(v_me);
begin
  if not exists (select 1 from public.exercises where id = p_exercise) then raise exception 'Exercice introuvable.'; end if;
  insert into public.exercise_pains (user_id, exercise_id) values (v_me, p_exercise) on conflict do nothing;
  delete from public.quests q where q.user_id = v_me and q.source = 'programme' and q.exercise_id = p_exercise
    and q.quest_date = v_today and q.status = 'a_faire';
  delete from public.program_items i using public.programs g
    where g.id = i.program_id and g.user_id = v_me and i.exercise_id = p_exercise and g.starts_on + i.day - 1 >= v_today
      and not exists (select 1 from public.quests q where q.user_id = v_me and q.source = 'programme'
        and q.exercise_id = p_exercise and q.quest_date = g.starts_on + i.day - 1);
end $$;

create function public.clear_pain(p_exercise text) returns void
language sql security definer set search_path = '' as $$
  delete from public.exercise_pains where user_id = private.require_user() and exercise_id = p_exercise;
$$;

-- Séances que le coach peut encore préparer cette semaine, et état de l'appel de la semaine.
create function public.coach_status() returns table (sessions integer, call_status text)
language sql stable security definer set search_path = '' as $$
  select private.sessions_left(g.id), (select c.status from public.coach_calls c where c.user_id = g.user_id and c.starts_on = g.starts_on)
  from public.programs g
  where g.user_id = private.require_user() and g.starts_on = private.week_start(g.user_id, private.today(g.user_id));
$$;

-- ───────────── Échanges avec l'IA (clé de service uniquement) ─────────────

-- Joueurs à servir cette nuit : une semaine neuve, et une activité récente pour ne pas payer pour rien.
create function public.coach_due() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select f.user_id from public.fitness_profiles f join public.profiles p on p.id = f.user_id
  where f.coach_enabled and p.onboarded_at is not null
    and private.week_start(p.id, private.coach_day(p.id)) = private.coach_day(p.id)
    and not exists (select 1 from public.coach_calls c where c.user_id = p.id and c.starts_on = private.coach_day(p.id))
    and exists (select 1 from public.quests q where q.user_id = p.id and q.status in ('en_attente', 'validee')
      and q.quest_date > private.coach_day(p.id) - 14);
$$;

-- Réserve l'appel de la semaine et renvoie ce que l'IA doit savoir : ni pseudo, ni identifiant.
create function public.coach_begin(p_user uuid, p_night boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_program public.programs; v_prev public.programs; v_fit public.fitness_profiles; v_level public.niveau;
  v_id uuid; v_sessions integer; v_gear text[];
begin
  select * into v_fit from public.fitness_profiles where user_id = p_user;
  if not found or not v_fit.coach_enabled then return null; end if;
  v_id := private.ensure_program(p_user, case when p_night then private.coach_day(p_user) else private.today(p_user) end);
  select * into v_program from public.programs where id = v_id;
  v_sessions := private.sessions_left(v_id);
  if v_sessions = 0 then return null; end if;
  insert into public.coach_calls (user_id, starts_on) values (p_user, v_program.starts_on) on conflict do nothing;
  if not found then return null; end if;

  select level into v_level from public.profiles where id = p_user;
  v_gear := case v_fit.equipment when 'salle' then array['aucun', 'elastiques', 'halteres', 'salle'] else array['aucun', v_fit.equipment] end;
  select * into v_prev from public.programs where user_id = p_user and starts_on < v_program.starts_on
    and starts_on >= v_program.starts_on - 7 order by starts_on desc limit 1;

  return jsonb_build_object(
    'program', v_id,
    'brief', jsonb_build_object(
      'niveau', v_level, 'objectif', v_fit.objective, 'materiel', v_fit.equipment, 'gene_signalee', v_fit.discomfort,
      'jours_disponibles', to_jsonb(private.open_days(v_id)), 'nombre_de_seances', v_sessions,
      'jours_deja_fixes', (select coalesce(jsonb_agg(distinct i.day), '[]') from public.program_items i
        where i.program_id = v_id and not i.day = any (private.open_days(v_id))),
      'ressenti_semaine_passee', v_prev.feeling,
      'semaine_passee', (select coalesce(jsonb_agg(jsonb_build_object(
          'jour', q.quest_date - v_program.starts_on + 8, 'exercice', q.exercise_id, 'series', q.sets, 'objectif', q.target,
          'resultat', q.status, 'quantite_declaree', (select r.reported from public.proofs r where r.quest_id = q.id order by r.attempt desc limit 1)
        ) order by q.quest_date, q.position), '[]') from public.quests q
        where q.user_id = p_user and q.source = 'programme' and q.exercise_id is not null
          and q.quest_date >= v_program.starts_on - 7 and q.quest_date < v_program.starts_on),
      'catalogue', (select jsonb_agg(jsonb_build_object('id', e.id, 'nom', e.name, 'unite', e.unit,
          'series_max', l.max_sets, 'objectif_min', l.min_target, 'objectif_max', l.max_target) order by e.id)
        from public.exercises e join public.exercise_limits l on l.exercise_id = e.id and l.level = v_level
        where e.equipment = any (v_gear)
          and not exists (select 1 from public.exercise_pains x where x.user_id = p_user and x.exercise_id = e.id))));
end $$;

-- Vérifie la réponse de l'IA puis remplace les jours encore libres. Une erreur annule tout.
create function public.coach_save(p_program uuid, p_content jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_program public.programs; v_open integer[]; v_sessions integer; v_level public.niveau; v_gear text;
  v_day jsonb; v_quest jsonb; v_n integer; v_pos integer; v_seen integer[] := '{}'; v_limit record;
begin
  select g.* into v_program from public.programs g join public.profiles p on p.id = g.user_id where g.id = p_program for update of p;
  if not found then raise exception 'Programme introuvable.'; end if;
  if not exists (select 1 from public.coach_calls where user_id = v_program.user_id and starts_on = v_program.starts_on and status = 'en_cours') then
    raise exception 'Aucun appel en cours.';
  end if;
  select p.level, f.equipment into v_level, v_gear from public.profiles p join public.fitness_profiles f on f.user_id = p.id where p.id = v_program.user_id;
  v_open := private.open_days(p_program); v_sessions := private.sessions_left(p_program);

  if jsonb_typeof(p_content -> 'jours') is distinct from 'array' or jsonb_array_length(p_content -> 'jours') <> v_sessions then
    raise exception 'Il faut exactement % séances.', v_sessions;
  end if;
  delete from public.program_items where program_id = p_program and day = any (v_open);

  for v_day in select value from jsonb_array_elements(p_content -> 'jours') loop
    v_n := (v_day ->> 'jour')::integer;
    if v_n is null or not v_n = any (v_open) or v_n = any (v_seen) then raise exception 'Jour % non disponible.', v_n; end if;
    v_seen := v_seen || v_n;
    if jsonb_typeof(v_day -> 'quetes') is distinct from 'array' or jsonb_array_length(v_day -> 'quetes') <> 3 then
      raise exception 'Il faut trois quêtes par jour.';
    end if;
    v_pos := 0;
    for v_quest in select value from jsonb_array_elements(v_day -> 'quetes') loop
      v_pos := v_pos + 1;
      select l.* into v_limit from public.exercise_limits l join public.exercises e on e.id = l.exercise_id
        where l.exercise_id = v_quest ->> 'exercice' and l.level = v_level
          and (e.equipment = 'aucun' or e.equipment = v_gear or v_gear = 'salle')
          and not exists (select 1 from public.exercise_pains x where x.user_id = v_program.user_id and x.exercise_id = l.exercise_id);
      if not found then raise exception 'Exercice non autorisé : %.', v_quest ->> 'exercice'; end if;
      if ((v_quest ->> 'series')::integer between 1 and v_limit.max_sets) is not true
        or ((v_quest ->> 'objectif')::integer between v_limit.min_target and v_limit.max_target) is not true
        or ((v_quest ->> 'repos')::integer between 0 and 180) is not true then
        raise exception 'Volume hors limites pour %.', v_limit.exercise_id;
      end if;
      insert into public.program_items (program_id, day, position, exercise_id, sets, target, rest_seconds)
        values (p_program, v_n, v_pos, v_limit.exercise_id, (v_quest ->> 'series')::smallint, (v_quest ->> 'objectif')::smallint, (v_quest ->> 'repos')::smallint);
    end loop;
  end loop;

  update public.programs set origin = 'ia', message = nullif(left(trim(p_content ->> 'message'), 240), '') where id = p_program;
  update public.coach_calls set status = 'reussi' where user_id = v_program.user_id and starts_on = v_program.starts_on;
end $$;

-- Échec : l'appel de la semaine est consommé, sauf si le service l'a refusé sans le facturer.
create function public.coach_fail(p_program uuid, p_refund boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_refund then
    delete from public.coach_calls c using public.programs g
      where g.id = p_program and c.user_id = g.user_id and c.starts_on = g.starts_on and c.status = 'en_cours';
  else
    update public.coach_calls c set status = 'echec' from public.programs g
      where g.id = p_program and c.user_id = g.user_id and c.starts_on = g.starts_on and c.status = 'en_cours';
  end if;
end $$;

-- ───────────── Droits et RLS ─────────────

revoke all on public.exercise_limits, public.programs, public.program_items, public.exercise_pains, public.coach_calls from anon, authenticated;
grant select on public.exercise_limits, public.programs, public.program_items, public.exercise_pains to authenticated;
grant all on public.exercise_limits, public.programs, public.program_items, public.exercise_pains, public.coach_calls to service_role;

revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.are_friends(uuid, uuid), private.in_challenge(uuid, uuid) to authenticated;
revoke execute on function public.set_coach(boolean), public.rate_week(uuid, text), public.report_pain(text),
  public.clear_pain(text), public.coach_status(), public.coach_due(), public.coach_begin(uuid, boolean),
  public.coach_save(uuid, jsonb), public.coach_fail(uuid, boolean) from public, anon, authenticated;
grant execute on function public.set_coach(boolean), public.rate_week(uuid, text), public.report_pain(text),
  public.clear_pain(text), public.coach_status() to authenticated;
grant execute on function public.coach_due(), public.coach_begin(uuid, boolean), public.coach_save(uuid, jsonb),
  public.coach_fail(uuid, boolean) to service_role;

alter table public.exercise_limits enable row level security;
alter table public.programs enable row level security;
alter table public.program_items enable row level security;
alter table public.exercise_pains enable row level security;
alter table public.coach_calls enable row level security;

create policy "limites" on public.exercise_limits for select to authenticated using (true);
create policy "soi" on public.programs for select to authenticated using (user_id = (select auth.uid()));
create policy "soi" on public.program_items for select to authenticated
  using (exists (select 1 from public.programs g where g.id = program_id and g.user_id = (select auth.uid())));
create policy "soi" on public.exercise_pains for select to authenticated using (user_id = (select auth.uid()));

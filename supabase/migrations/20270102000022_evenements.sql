-- Calisthénie : nouveaux exercices, et un défi par mois ouvert à tous les joueurs.
-- Un défi avance par étapes ; chaque séance est une quête ordinaire, filmée ou jouée en solo.

-- ───────────── Exercices ─────────────

alter table public.exercises add column skill boolean not null default false;
alter table public.exercises drop constraint exercises_equipment_check;
alter table public.exercises add constraint exercises_equipment_check
  check (equipment in ('aucun', 'elastiques', 'halteres', 'salle', 'barre'));

insert into public.exercises (id, name, unit, instruction, equipment, skill) values
  ('pont_fessier', 'Pont fessier', 'reps', 'Sur le dos, pieds à plat, monte le bassin et serre les fesses.', 'aucun', false),
  ('superman', 'Superman', 'secondes', 'Sur le ventre, décolle les bras et les jambes, regard vers le sol.', 'aucun', false),
  ('pompes_inclinees', 'Pompes inclinées', 'reps', 'Mains sur un banc solide et calé, corps droit de la tête aux talons.', 'aucun', false),
  ('rowing_sac', 'Rowing avec un sac à dos', 'reps', 'Buste penché, dos plat, tire le sac vers le ventre, coudes en arrière.', 'aucun', false),
  ('cobra', 'Cobra', 'secondes', 'Sur le ventre, décolle la poitrine, bras en arrière, omoplates serrées.', 'aucun', false),
  ('presse_coudes', 'Presse des coudes', 'secondes', 'Sur le dos, pousse les coudes dans le sol pour décoller le haut du dos.', 'aucun', false),
  ('pompes_archer', 'Pompes archer', 'reps', 'Mains très écartées, descends d''un côté, l''autre bras reste tendu. Compte les deux côtés.', 'aucun', true),
  ('pompes_un_bras', 'Pompes à un bras', 'reps', 'Pieds écartés, une main au sol, hanches face au sol. Compte les deux bras.', 'aucun', true),
  ('pompes_diamant', 'Pompes diamant', 'reps', 'Mains rapprochées sous la poitrine, coudes près du corps.', 'aucun', true),
  ('pompes_piquees', 'Pompes piquées', 'reps', 'Fesses hautes, descends la tête entre les mains.', 'aucun', true),
  ('dips_chaise', 'Dips sur chaise', 'reps', 'Chaise calée contre un mur. Descends sans dépasser l''angle droit des coudes.', 'aucun', true),
  ('gainage_creux', 'Gainage creux', 'secondes', 'Sur le dos, bas du dos collé au sol, épaules et jambes décollées.', 'aucun', true),
  ('equerre', 'Équerre', 'secondes', 'Assis, pousse dans les mains et décolle les fesses, jambes devant toi.', 'aucun', true),
  ('squats_chaise', 'Squat une jambe sur chaise', 'reps', 'Assieds-toi sur une jambe, puis remonte. Compte les deux jambes.', 'aucun', true),
  ('squats_une_jambe', 'Squat une jambe', 'reps', 'Descends sur une jambe, l''autre tendue devant. Compte les deux jambes.', 'aucun', true),
  ('pompes_scapulaires', 'Pompes scapulaires', 'reps', 'Bras tendus, rapproche puis écarte les omoplates, sans plier les coudes.', 'aucun', true),
  ('planche_penchee', 'Planche penchée', 'secondes', 'Bras tendus, avance les épaules devant les mains et tiens.', 'aucun', true),
  ('pompes_penchees', 'Pompes penchées', 'reps', 'Mains près des hanches, épaules en avant des mains pendant tout le geste.', 'aucun', true),
  ('grenouille', 'Grenouille', 'secondes', 'En équilibre sur les mains, genoux posés contre les bras.', 'aucun', true),
  ('planche_groupee', 'Planche groupée', 'secondes', 'Sur les mains, bras tendus, genoux serrés contre la poitrine.', 'aucun', true),
  ('planche_groupee_avancee', 'Planche groupée avancée', 'secondes', 'Comme la planche groupée, dos plat et genoux sous les hanches.', 'aucun', true),
  ('pompes_planche_groupee', 'Pompes en planche groupée', 'reps', 'En planche groupée, plie les bras puis repousse, sans poser les pieds.', 'aucun', true),
  ('pompes_planche', 'Pompes en planche', 'reps', 'Corps droit à l''horizontale, seules les mains touchent le sol.', 'aucun', true),
  ('suspension', 'Suspension à la barre', 'secondes', 'Bras tendus, épaules actives, sans te balancer.', 'barre', true),
  ('tractions_australiennes', 'Tractions australiennes', 'reps', 'Sous une barre basse et solide, corps droit, tire la poitrine vers la barre.', 'barre', true),
  ('releves_genoux', 'Relevés de genoux à la barre', 'reps', 'Suspendu, monte les genoux à hauteur de hanches, sans élan.', 'barre', true),
  ('tractions_negatives', 'Tractions négatives', 'reps', 'Pars menton au-dessus de la barre et descends en cinq secondes.', 'barre', true),
  ('tractions', 'Tractions', 'reps', 'Bras tendus en bas, menton au-dessus de la barre en haut.', 'barre', true);

-- Jouables en versus. Les figures d'équilibre en sont exclues : trop risquées en course au nombre.
insert into public.exercise_goals (exercise_id, level, daily)
select g.id, l.level, l.daily from (values
  ('pompes_inclinees', 15, 40, 80), ('rowing_sac', 15, 40, 80), ('cobra', 30, 75, 150), ('presse_coudes', 30, 75, 150),
  ('pont_fessier', 20, 45, 90), ('superman', 40, 90, 180), ('pompes_diamant', 5, 20, 50), ('pompes_piquees', 5, 20, 45),
  ('dips_chaise', 8, 30, 70), ('gainage_creux', 30, 75, 160), ('squats_chaise', 8, 20, 50),
  ('suspension', 30, 75, 150), ('tractions_australiennes', 8, 25, 60), ('releves_genoux', 8, 25, 50), ('tractions', 2, 12, 40)
) as g (id, d, i, a)
cross join lateral (values
  ('debutant'::public.niveau, g.d), ('intermediaire'::public.niveau, g.i), ('avance'::public.niveau, g.a)
) as l (level, daily);

-- Proposables par le coach et en quête surprise : sans barre, et sans figure d'équilibre.
insert into public.exercise_limits (level, exercise_id, max_sets, min_target, max_target) values
  ('debutant', 'pompes_inclinees', 3, 5, 15), ('debutant', 'cobra', 3, 10, 30), ('debutant', 'presse_coudes', 3, 10, 20),
  ('intermediaire', 'pompes_inclinees', 4, 10, 25), ('intermediaire', 'rowing_sac', 4, 8, 20), ('intermediaire', 'cobra', 3, 15, 45),
  ('avance', 'rowing_sac', 4, 12, 25),
  ('debutant', 'pont_fessier', 3, 8, 15), ('debutant', 'superman', 3, 10, 30),
  ('intermediaire', 'pont_fessier', 4, 12, 25), ('intermediaire', 'superman', 3, 20, 45), ('intermediaire', 'pompes_diamant', 3, 4, 12),
  ('intermediaire', 'pompes_piquees', 3, 4, 12), ('intermediaire', 'dips_chaise', 4, 6, 15), ('intermediaire', 'gainage_creux', 3, 15, 40),
  ('avance', 'pont_fessier', 4, 15, 35), ('avance', 'superman', 4, 30, 60), ('avance', 'pompes_diamant', 5, 8, 20),
  ('avance', 'pompes_piquees', 4, 8, 18), ('avance', 'dips_chaise', 5, 12, 25), ('avance', 'gainage_creux', 4, 25, 60);

-- ───────────── Défi du mois ─────────────

create table public.events (
  id text primary key,
  title text not null,
  pitch text not null,
  -- Ce qu'il faut savoir avant de se lancer.
  caution text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  check (ends_at > starts_at)
);
create table public.event_steps (
  event_id text not null references public.events (id) on delete cascade,
  position smallint not null check (position > 0),
  exercise_id text not null references public.exercises (id),
  sets smallint not null check (sets between 1 and 10),
  target smallint not null check (target between 1 and 500),
  -- Séances validées qui ouvrent l'étape suivante.
  sessions smallint not null default 2 check (sessions > 0),
  xp smallint not null check (xp in (10, 20, 30, 40, 60)),
  primary key (event_id, position)
);
create table public.event_members (
  event_id text not null references public.events (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (event_id, user_id)
);
create index on public.event_members (user_id);

alter type public.quete_source add value 'evenement';
alter table public.quests add column event_id text;
alter table public.quests add column event_step smallint;
alter table public.quests add constraint quests_event_fkey
  foreign key (event_id, event_step) references public.event_steps (event_id, position);
create unique index quests_event_day on public.quests (user_id, quest_date) where event_id is not null;
create index quests_event on public.quests (event_id, user_id) where event_id is not null;

insert into public.events (id, title, pitch, caution, starts_at, ends_at) values
  ('2027-01-planche', 'Objectif pompes en planche',
   'La figure reine de la calisthénie : des pompes sans que les pieds touchent le sol. Dix niveaux y mènent, du banc jusqu''à l''envol, pour préparer les poignets, les tendons et les épaules.',
   'Les derniers niveaux demandent souvent plus d''un an d''entraînement. Le but du mois est d''avancer, pas de brûler les étapes.',
   '2027-01-01T00:00Z', '2027-02-01T00:00Z'),
  ('2027-02-traction', 'Objectif première traction',
   'Se hisser à la force des bras, menton au-dessus de la barre. Chaque étape renforce la prise, le dos, puis le geste complet.',
   'Il te faut une barre solide, chez toi ou au parc. Teste-la avant de t''y suspendre.',
   '2027-02-01T00:00Z', '2027-03-01T00:00Z'),
  ('2027-03-pistol', 'Objectif squat une jambe',
   'Descendre et remonter sur une seule jambe : de la force, de l''équilibre et de la souplesse.',
   'Garde un mur ou une chaise à portée de main, et arrête si un genou te fait mal.',
   '2027-03-01T00:00Z', '2027-04-01T00:00Z'),
  ('2027-04-dos', 'Objectif dos solide',
   'Un sac à dos et un peu de place au sol suffisent pour renforcer tout le dos et se tenir plus droit.',
   'Remplis le sac petit à petit, et garde le dos plat. Arrête si tu sens une douleur dans le bas du dos.',
   '2027-04-01T00:00Z', '2027-05-01T00:00Z');
-- Janvier : une réussite suffit jusqu'au niveau 5, puis deux, le temps que les tendons suivent.
insert into public.event_steps (event_id, position, exercise_id, sets, target, sessions, xp) values
  ('2027-01-planche', 1, 'pompes_inclinees', 1, 15, 1, 10), ('2027-01-planche', 2, 'pompes_genoux', 1, 15, 1, 10),
  ('2027-01-planche', 3, 'pompes', 1, 20, 1, 20), ('2027-01-planche', 4, 'pompes_diamant', 1, 10, 1, 20),
  ('2027-01-planche', 5, 'pompes_declinees', 1, 15, 1, 20), ('2027-01-planche', 6, 'pompes_piquees', 1, 10, 2, 30),
  ('2027-01-planche', 7, 'pompes_archer', 1, 10, 2, 30), ('2027-01-planche', 8, 'pompes_un_bras', 1, 6, 2, 40),
  ('2027-01-planche', 9, 'pompes_planche_groupee', 1, 3, 2, 60), ('2027-01-planche', 10, 'pompes_planche', 1, 1, 2, 60);
insert into public.event_steps (event_id, position, exercise_id, sets, target, xp) values
  ('2027-04-dos', 1, 'cobra', 3, 15, 20), ('2027-04-dos', 2, 'presse_coudes', 3, 15, 20),
  ('2027-04-dos', 3, 'rowing_sac', 3, 12, 30), ('2027-04-dos', 4, 'superman', 3, 20, 30), ('2027-04-dos', 5, 'rowing_sac', 4, 20, 40),
  ('2027-02-traction', 1, 'suspension', 3, 20, 20), ('2027-02-traction', 2, 'tractions_australiennes', 3, 8, 20),
  ('2027-02-traction', 3, 'releves_genoux', 3, 8, 30), ('2027-02-traction', 4, 'tractions_negatives', 3, 4, 40),
  ('2027-02-traction', 5, 'tractions', 3, 1, 60), ('2027-02-traction', 6, 'tractions', 3, 5, 60),
  ('2027-03-pistol', 1, 'squats', 3, 20, 20), ('2027-03-pistol', 2, 'fentes', 3, 16, 20),
  ('2027-03-pistol', 3, 'squats_chaise', 3, 10, 30), ('2027-03-pistol', 4, 'squats_une_jambe', 3, 2, 40),
  ('2027-03-pistol', 5, 'squats_une_jambe', 3, 10, 60);

create function public.join_event(p_event text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.require_user();
begin
  if not exists (select 1 from public.profiles where id = v_me and username is not null) then raise exception 'Termine d''abord ton inscription.'; end if;
  if not exists (select 1 from public.events where id = p_event and now() >= starts_at and now() < ends_at) then
    raise exception 'Ce défi n''est pas ouvert.';
  end if;
  insert into public.event_members (event_id, user_id) values (p_event, v_me) on conflict do nothing;
end $$;

-- Quitter retire du classement public. Les séances et l'XP gagnée restent.
create function public.leave_event(p_event text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.require_user();
begin
  delete from public.event_members where event_id = p_event and user_id = v_me;
  delete from public.quests where event_id = p_event and user_id = v_me and status = 'a_faire'
    and not exists (select 1 from public.proofs p where p.quest_id = quests.id);
end $$;

create function private.event_done(p_user uuid, p_event text, p_step integer) returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.quests
    where user_id = p_user and event_id = p_event and event_step = p_step and status = 'validee';
$$;

create function public.event_progress(p_event text) returns table (step integer, done integer, unlocked boolean)
language sql stable security definer set search_path = '' as $$
  with s as (
    select e.position::int as n, e.sessions, private.event_done(private.require_user(), p_event, e.position) as done
    from public.event_steps e where e.event_id = p_event)
  select n, done, coalesce(lag(done >= sessions) over (order by n), true) from s order by n;
$$;

create function public.start_event_step(p_event text, p_step integer) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.require_user(); v_today date; v_step public.event_steps; v_before public.event_steps; v_exercise public.exercises; v_id uuid;
begin
  -- Un appui à la fois.
  perform 1 from public.profiles where id = v_me for update;
  v_today := private.today(v_me);
  if not exists (select 1 from public.event_members where event_id = p_event and user_id = v_me) then raise exception 'Rejoins d''abord le défi.'; end if;
  if not exists (select 1 from public.events where id = p_event and now() >= starts_at and now() < ends_at) then raise exception 'Ce défi est terminé.'; end if;
  select * into v_step from public.event_steps where event_id = p_event and position = p_step;
  if not found then raise exception 'Étape introuvable.'; end if;
  select * into v_before from public.event_steps where event_id = p_event and position = p_step - 1;
  if found and private.event_done(v_me, p_event, p_step - 1) < v_before.sessions then
    raise exception 'Termine d''abord l''étape précédente.';
  end if;
  if exists (select 1 from public.quests where user_id = v_me and event_id is not null and quest_date = v_today and status = 'a_faire') then
    raise exception 'Ta séance du défi est déjà dans tes quêtes du jour.';
  end if;
  -- Un jour de repos entre deux séances : les tendons récupèrent moins vite que les muscles.
  if exists (select 1 from public.quests where user_id = v_me and event_id is not null and quest_date >= v_today - 1 and status <> 'a_faire') then
    raise exception 'Laisse un jour de repos à tes poignets et à tes tendons entre deux séances.';
  end if;
  select * into v_exercise from public.exercises where id = v_step.exercise_id;
  insert into public.quests (user_id, created_by, source, title, instruction, sets, target, unit, xp, quest_date, exercise_id, event_id, event_step)
    values (v_me, v_me, 'evenement', v_exercise.name, v_exercise.instruction, v_step.sets, v_step.target, v_exercise.unit, v_step.xp, v_today,
      v_exercise.id, p_event, v_step.position) returning id into v_id;
  return v_id;
end $$;

-- Classement ouvert à tous : pseudo, emblème, XP du défi et étape. Jamais de vidéo.
create function public.event_ranking(p_event text)
returns table (place integer, user_id uuid, username text, avatar text, xp integer, unverified integer, step integer, players integer)
language sql stable security definer set search_path = '' as $$
  with scores as (
    select m.user_id, m.joined_at, coalesce(sum(x.amount), 0)::int as xp, coalesce(sum(x.amount) filter (where q.solo), 0)::int as unverified,
      coalesce(max(q.event_step) filter (where x.amount is not null), 0)::int as step
    from public.event_members m
    left join public.quests q on q.user_id = m.user_id and q.event_id = m.event_id and q.status = 'validee'
    left join public.xp_events x on x.user_id = m.user_id and x.reason = 'quete' and x.source_key = q.id::text
    where m.event_id = p_event group by m.user_id, m.joined_at),
  ranked as (
    select s.*, rank() over (order by s.xp desc)::int as place, row_number() over (order by s.xp desc, s.joined_at, s.user_id) as line,
      count(*) over ()::int as players from scores s)
  select r.place, r.user_id, p.username, p.avatar, r.xp, r.unverified, r.step, r.players
  from ranked r join public.profiles p on p.id = r.user_id
  where (r.line <= 50 or r.user_id = private.require_user()) and not private.blocked(private.require_user(), r.user_id)
  order by r.line;
$$;

-- ───────────── Se protéger d'un inconnu du classement ─────────────

create function private.is_public_player(p_player uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.event_members where user_id = p_player);
$$;

create function public.block_rival(p_player uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.require_user();
begin
  if private.are_friends(v_me, p_player) then perform public.block_player(p_player); return; end if;
  if p_player is null or p_player = v_me or not private.is_public_player(p_player) then raise exception 'Ce joueur n''est plus dans le défi.'; end if;
  insert into public.blocks (blocker, blocked, username)
    select v_me, id, coalesce(username, 'Joueur') from public.profiles where id = p_player on conflict do nothing;
  update public.friend_requests set status = 'annulee' where status = 'attente' and ((sender = v_me and receiver = p_player) or (sender = p_player and receiver = v_me));
end $$;

-- Identique à la version précédente, avec en plus les joueurs visibles dans un classement ouvert.
create or replace function public.report_player(p_player uuid, p_reason text, p_details text, p_proof uuid default null, p_versus boolean default false)
returns table (report uuid, source text)
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.require_user(); v_name text;
begin
  if p_proof is not null then
    if p_versus then select user_id, path into p_player, source from public.challenge_proofs
      where id = p_proof and reviewer_id = v_me and purged_at is null and status::text <> 'retiree';
    else select user_id, path into p_player, source from public.proofs
      where id = p_proof and private.is_judge(id, v_me) and purged_at is null and status::text <> 'retiree'; end if;
    if source is null then raise exception 'Cette vidéo n''est plus disponible.'; end if;
  elsif p_player is null or p_player = v_me or not (private.are_friends(v_me, p_player) or private.is_public_player(p_player)) then
    raise exception 'Ce joueur n''est plus ton allié.';
  end if;
  if (select count(*) from public.reports r where r.reporter = v_me and r.created_at > now() - interval '24 hours') >= 10 then
    raise exception 'Tu as déjà envoyé dix signalements aujourd''hui. Tu peux aussi bloquer ce joueur.';
  end if;
  select coalesce(username, 'Joueur') into v_name from public.profiles where id = p_player;
  insert into public.reports (reporter, reported, reported_name, reason, details)
    values (v_me, p_player, v_name, p_reason, trim(coalesce(p_details, ''))) returning id into report;
  return next;
end $$;

-- ───────────── Droits ─────────────

revoke all on public.events, public.event_steps, public.event_members from anon, authenticated;
grant select on public.events, public.event_steps, public.event_members to authenticated;
grant all on public.events, public.event_steps, public.event_members to service_role;
alter table public.events enable row level security;
alter table public.event_steps enable row level security;
alter table public.event_members enable row level security;
create policy "defis" on public.events for select to authenticated using (true);
create policy "etapes" on public.event_steps for select to authenticated using (true);
create policy "soi" on public.event_members for select to authenticated using (user_id = (select auth.uid()));

revoke execute on function private.event_done(uuid, text, integer), private.is_public_player(uuid) from public, anon, authenticated;
revoke execute on function public.join_event(text), public.leave_event(text), public.event_progress(text), public.start_event_step(text, integer),
  public.event_ranking(text), public.block_rival(uuid) from public, anon;
grant execute on function public.join_event(text), public.leave_event(text), public.event_progress(text), public.start_event_step(text, integer),
  public.event_ranking(text), public.block_rival(uuid) to authenticated;

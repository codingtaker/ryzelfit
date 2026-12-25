-- Motivation : coup de coude, quête surprise, coffre de la semaine, retour en douceur.

-- Une valeur ajoutée ici n'est utilisable qu'après cette migration : elle n'apparaît que dans des
-- corps de fonctions plpgsql, ou comparée en texte.
alter type public.quete_source add value 'surprise';
alter type public.quete_source add value 'retour';

alter table public.quests add column expires_at timestamptz;
-- Une quête surprise rapporte le double : 20, 40 ou 60.
alter table public.quests drop constraint quests_xp_check;
alter table public.quests add constraint quests_xp_check check (xp in (10, 20, 30, 40, 60));
alter table public.xp_events drop constraint xp_events_reason_check;
alter table public.xp_events add constraint xp_events_reason_check
  check (reason in ('quete', 'journee', 'versus', 'raid', 'retour', 'coffre'));
alter table public.user_badges drop constraint user_badges_badge_check;
alter table public.user_badges add constraint user_badges_badge_check check (badge in
  ('premiere', 'parfaite', 'leve_tot', 'flamme_7', 'flamme_30', 'duo_7', 'juge_10', 'phenix', 'centurion', 'boss_5', 'tresor'));
alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('quetes', 'preuve', 'flamme', 'defi', 'surprise', 'coup'));
alter table public.notification_settings add column nudges boolean not null default true;

create table public.nudges (
  sender uuid not null references public.profiles (id) on delete cascade,
  receiver uuid not null references public.profiles (id) on delete cascade,
  -- Jour de celui qui reçoit : c'est sa journée qui compte.
  day date not null,
  created_at timestamptz not null default now(),
  primary key (sender, receiver, day),
  check (sender <> receiver)
);
create index on public.nudges (receiver, day);

-- Aucun droit de lecture : l'heure doit rester une surprise.
create table public.surprises (
  user_id uuid not null references public.profiles (id) on delete cascade,
  week date not null,
  opens_at timestamptz not null,
  done boolean not null default false,
  primary key (user_id, week)
);

create table public.rewards (
  id text primary key,
  kind text not null check (kind in ('titre', 'cadre')),
  name text not null
);
insert into public.rewards (id, kind, name) values
  ('infatigable', 'titre', 'Infatigable'), ('coeur_braise', 'titre', 'Cœur de braise'), ('poigne_fer', 'titre', 'Poigne de fer'),
  ('terreur_squats', 'titre', 'Terreur des squats'), ('mollets_acier', 'titre', 'Mollets d''acier'), ('sans_excuse', 'titre', 'Sans excuse'),
  ('legende_salon', 'titre', 'Légende du salon'), ('souffle_dragon', 'titre', 'Souffle de dragon'),
  ('laurier', 'cadre', 'Laurier'), ('pointes', 'cadre', 'Pointes'), ('anneaux', 'cadre', 'Double anneau'), ('runes', 'cadre', 'Runes');

create table public.chests (
  user_id uuid not null references public.profiles (id) on delete cascade,
  week date not null,
  -- Vide : tout était déjà gagné, le coffre a donné de l'XP.
  reward_id text references public.rewards (id),
  opened_at timestamptz not null default now(),
  primary key (user_id, week)
);
alter table public.profiles add column title text references public.rewards (id), add column frame text references public.rewards (id);

-- ───────────── Fonctions internes ─────────────

create function private.week_of(d date) returns date
language sql immutable set search_path = '' as $$ select date_trunc('week', d::timestamp)::date; $$;

-- Seules les quêtes validées comptent : un coffre ne se reprend pas.
create function private.chest_days(p_user uuid, p_week date) returns integer
language sql stable security definer set search_path = '' as $$
  select count(distinct quest_date)::integer from public.quests
  where user_id = p_user and status = 'validee' and quest_date between p_week and p_week + 6;
$$;

-- Tire l'heure de la semaine, puis crée la quête quand elle sonne. Ouverte deux heures, entre 10 h et 20 h.
create function private.open_surprise(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_profile public.profiles; v_today date; v_week date; v_row public.surprises; v_opens timestamptz; v_x record;
begin
  -- L'application et le réveil automatique peuvent se croiser : un seul crée la quête.
  select * into v_profile from public.profiles where id = p_user for update;
  if v_profile.onboarded_at is null then return; end if;
  v_today := private.today(p_user); v_week := private.week_of(v_today);

  select * into v_row from public.surprises where user_id = p_user and week = v_week;
  if not found then
    select s at time zone v_profile.timezone into v_opens
      from generate_series(v_today::timestamp, (v_week + 6)::timestamp, interval '1 day') d,
        generate_series(d + interval '10 hours', d + interval '18 hours', interval '15 minutes') s
      where s at time zone v_profile.timezone > now() + interval '1 hour'
      order by random() limit 1;
    -- Trop tard cette semaine : rendez-vous lundi.
    if v_opens is null then return; end if;
    insert into public.surprises (user_id, week, opens_at) values (p_user, v_week, v_opens);
    return;
  end if;
  if v_row.done or v_row.opens_at > now() then return; end if;
  if v_row.opens_at + interval '2 hours' <= now() then
    update public.surprises set done = true where user_id = p_user and week = v_week;
    return;
  end if;

  perform private.ensure_program(p_user, v_today);
  -- Un repos prévu reste un repos : même heure le lendemain, s'il en reste un dans la semaine.
  if v_today = any (private.rest_days(p_user)) then
    if v_today < v_week + 6 then
      update public.surprises set opens_at = opens_at + interval '1 day' where user_id = p_user and week = v_week;
    else update public.surprises set done = true where user_id = p_user and week = v_week; end if;
    return;
  end if;

  update public.surprises set done = true where user_id = p_user and week = v_week;
  select e.*, (l.min_target + l.max_target) / 2 as goal into v_x
    from public.exercises e join public.exercise_limits l on l.exercise_id = e.id and l.level = v_profile.level
    where e.equipment = 'aucun' and e.unit in ('reps', 'secondes')
      and not exists (select 1 from public.exercise_pains x where x.user_id = p_user and x.exercise_id = e.id)
    order by random() limit 1;
  if not found then return; end if;
  insert into public.quests (user_id, source, title, instruction, sets, target, unit, xp, quest_date, exercise_id, expires_at)
    values (p_user, 'surprise', v_x.name, v_x.instruction, 1, v_x.goal, v_x.unit,
      case v_profile.level when 'debutant' then 20 when 'intermediaire' then 40 else 60 end, v_today, v_x.id, v_row.opens_at + interval '2 hours');
end $$;

-- Après sept jours sans quête : une seule série, au plus bas de son niveau. Proposée chaque jour jusqu'à la reprise.
create function private.welcome_back(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_level public.niveau; v_today date := private.today(p_user); v_last date; v_x record;
begin
  select level into v_level from public.profiles where id = p_user for update;
  select max(d) into v_last from unnest(private.active_days(p_user)) d where d <= v_today;
  -- Jamais joué : c'est un début, pas un retour.
  if v_last is null or v_today - v_last < 7 then return; end if;
  if exists (select 1 from public.quests where user_id = p_user and source = 'retour' and quest_date = v_today) then return; end if;
  select e.*, l.min_target into v_x
    from public.exercises e join public.exercise_limits l on l.exercise_id = e.id and l.level = v_level
    where e.id in ('squats', 'fentes', 'gainage', 'montees_genoux', 'etirements')
      and not exists (select 1 from public.exercise_pains x where x.user_id = p_user and x.exercise_id = e.id)
    order by (e.id = 'etirements'), random() limit 1;
  if not found then return; end if;
  insert into public.quests (user_id, source, title, instruction, sets, target, unit, xp, quest_date, exercise_id)
    values (p_user, 'retour', v_x.name, v_x.instruction, 1, v_x.min_target, v_x.unit, 10, v_today, v_x.id);
end $$;

-- ───────────── Actions du joueur ─────────────

create function public.nudge_friend(p_friend uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.require_user(); v_day date; v_name text;
begin
  if p_friend is null or not private.are_friends(v_me, p_friend) then raise exception 'Ce joueur n''est plus ton allié.'; end if;
  select username into v_name from public.profiles where id = p_friend and onboarded_at is not null;
  if not found then raise exception 'Ton allié n''a pas encore terminé son inscription.'; end if;
  v_day := private.today(p_friend);
  if v_day = any (private.active_days(p_friend)) then raise exception '% a déjà bougé aujourd''hui.', v_name; end if;
  perform private.ensure_program(p_friend, v_day);
  if v_day = any (private.rest_days(p_friend)) then raise exception 'C''est jour de repos pour %.', v_name; end if;
  insert into public.nudges (sender, receiver, day) values (v_me, p_friend, v_day) on conflict do nothing;
  if not found then raise exception 'Un seul coup de coude par jour. Laisse-lui le temps.'; end if;
end $$;

-- Alliés à relancer aujourd'hui : rien de fait, et pas un jour de repos.
create function public.nudge_status() returns table (user_id uuid, sent boolean)
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.require_user(); v_friend uuid; v_day date;
begin
  for v_friend in select p.id from public.friendships f
    join public.profiles p on p.id = case when f.user_a = v_me then f.user_b else f.user_a end
    where v_me in (f.user_a, f.user_b) and p.onboarded_at is not null order by p.id
  loop
    v_day := private.today(v_friend);
    perform private.ensure_program(v_friend, v_day);
    continue when v_day = any (private.active_days(v_friend)) or v_day = any (private.rest_days(v_friend));
    user_id := v_friend;
    sent := exists (select 1 from public.nudges n where n.sender = v_me and n.receiver = v_friend and n.day = v_day);
    return next;
  end loop;
end $$;

-- Pseudos de ceux qui m'ont relancé aujourd'hui.
create function public.my_nudges() returns setof text
language plpgsql stable security definer set search_path = '' as $$
declare v_me uuid := private.require_user();
begin
  return query select p.username from public.nudges n join public.profiles p on p.id = n.sender
    where n.receiver = v_me and n.day = private.today(v_me) and private.are_friends(n.sender, v_me) order by n.created_at;
end $$;

create function public.chest_status() returns table (days integer, ready boolean, opened boolean)
language plpgsql stable security definer set search_path = '' as $$
declare v_me uuid := private.require_user(); v_week date := private.week_of(private.today(v_me));
begin
  days := private.chest_days(v_me, v_week);
  opened := exists (select 1 from public.chests c where c.user_id = v_me and c.week = v_week);
  -- Une preuve du dimanche peut être validée le lundi : le coffre précédent reste ouvrable une semaine.
  ready := (days >= 5 and not opened) or (private.chest_days(v_me, v_week - 7) >= 5
    and not exists (select 1 from public.chests c where c.user_id = v_me and c.week = v_week - 7));
  return next;
end $$;

-- Renvoie la récompense, ou rien si le coffre a donné de l'XP.
create function public.open_chest() returns text
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.require_user(); v_now date; v_week date; v_reward text;
begin
  perform 1 from public.profiles where id = v_me for update;
  v_now := private.week_of(private.today(v_me));
  select w into v_week from unnest(array[v_now - 7, v_now]) w
    where private.chest_days(v_me, w) >= 5 and not exists (select 1 from public.chests c where c.user_id = v_me and c.week = w)
    order by w limit 1;
  if v_week is null then raise exception 'Ce coffre s''ouvre après cinq jours actifs dans la semaine.'; end if;
  select r.id into v_reward from public.rewards r
    where not exists (select 1 from public.chests c where c.user_id = v_me and c.reward_id = r.id) order by random() limit 1;
  insert into public.chests (user_id, week, reward_id) values (v_me, v_week, v_reward);
  insert into public.user_badges (user_id, badge) values (v_me, 'tresor') on conflict do nothing;
  if v_reward is null then
    insert into public.xp_events (user_id, amount, reason, source_key) values (v_me, 50, 'coffre', v_week::text) on conflict do nothing;
  end if;
  return v_reward;
end $$;

create function public.wear_rewards(p_title text, p_frame text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.require_user();
begin
  if (p_title is not null and not exists (select 1 from public.chests c join public.rewards r on r.id = c.reward_id
        where c.user_id = v_me and r.id = p_title and r.kind = 'titre'))
    or (p_frame is not null and not exists (select 1 from public.chests c join public.rewards r on r.id = c.reward_id
        where c.user_id = v_me and r.id = p_frame and r.kind = 'cadre')) then
    raise exception 'Cette récompense n''est pas encore à toi.';
  end if;
  update public.profiles set title = p_title, frame = p_frame where id = v_me;
end $$;

-- La valeur par défaut garde l'ancienne version du site fonctionnelle pendant la mise en ligne.
drop function public.save_notification_settings(boolean, boolean, boolean, boolean, smallint, smallint);
create function public.save_notification_settings(
  p_quests boolean, p_proofs boolean, p_flame boolean, p_versus boolean, p_quiet_start smallint, p_quiet_end smallint, p_nudges boolean default true
) returns void
language sql security definer set search_path = '' as $$
  insert into public.notification_settings (user_id, quests, proofs, flame, versus, quiet_start, quiet_end, nudges)
    values (private.require_user(), p_quests, p_proofs, p_flame, p_versus, p_quiet_start, p_quiet_end, p_nudges)
    on conflict (user_id) do update set quests = excluded.quests, proofs = excluded.proofs, flame = excluded.flame,
      versus = excluded.versus, quiet_start = excluded.quiet_start, quiet_end = excluded.quiet_end, nudges = excluded.nudges;
$$;

-- ───────────── Fonctions existantes, complétées ─────────────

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

  perform private.open_surprise(v_me);
  perform private.welcome_back(v_me);

  for v_proof in select id from public.proofs
    where status = 'en_attente' and created_at < now() - interval '24 hours'
      and (user_id = v_me or reviewer_id = v_me)
  loop perform private.validate_proof(v_proof, true, null); end loop;

  return query select v_today, private.gesture(v_today), v_day;
end $$;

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

  if v_quest.source = 'retour' then
    insert into public.xp_events (user_id, amount, reason, source_key)
      values (v_quest.user_id, 30, 'retour', v_quest.id::text) on conflict do nothing;
  end if;

  if v_quest.source = 'programme' and (
    select count(*) >= 2 and bool_and(status = 'validee') from public.quests
    where user_id = v_quest.user_id and quest_date = v_quest.quest_date and source = 'programme'
  ) then
    insert into public.xp_events (user_id, amount, reason, source_key)
      values (v_quest.user_id, 20, 'journee', v_quest.quest_date::text)
      on conflict do nothing;
  end if;
end $$;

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
  -- Dix minutes de marge pour l'envoi. Le second essai suit la règle ordinaire : le juge a pu tarder.
  if v_attempts = 0 and v_quest.expires_at + interval '10 minutes' < now() then
    raise exception 'Cette quête surprise est refermée. La prochaine arrivera sans prévenir.';
  end if;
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

create or replace function private.next_notification(p_user uuid, out kind text, out keys text[], out payload jsonb)
language plpgsql security definer set search_path = '' as $$
declare
  v_set public.notification_settings; v_tz text; v_onboarded timestamptz;
  v_hour integer; v_today date; v_sent integer; v_program uuid; v_streak record; v_count integer; v_from text[];
begin
  select * into v_set from public.notification_settings where user_id = p_user;
  select timezone, onboarded_at into v_tz, v_onboarded from public.profiles where id = p_user;
  if v_set.user_id is null or v_onboarded is null then return; end if;
  v_hour := extract(hour from now() at time zone v_tz);
  v_today := private.today(p_user);
  if v_hour >= v_set.quiet_start or v_hour < v_set.quiet_end then return; end if;

  -- Trois messages par jour, dont un gardé pour le soir : la flamme se joue à ce moment-là.
  select count(distinct n.message_id) into v_sent from public.notifications n
    where n.user_id = p_user and (n.sent_at at time zone v_tz)::date = v_today;
  -- Une fois par semaine et pour deux heures : la quête surprise passe avant la réserve du soir.
  if v_sent >= 3 then return; end if;
  if v_set.quests then
    perform private.open_surprise(p_user);
    select array[q.id::text], jsonb_build_object('titre', q.title, 'xp', q.xp, 'minutes', floor(extract(epoch from q.expires_at - now()) / 60))
      into keys, payload from public.quests q
      where q.user_id = p_user and q.source = 'surprise' and q.status = 'a_faire' and q.expires_at > now() + interval '10 minutes'
        and not exists (select 1 from public.notifications n where n.user_id = p_user and n.kind = 'surprise' and n.source_key = q.id::text)
      limit 1;
    if keys is not null then kind := 'surprise'; return; end if;
  end if;
  if v_sent >= (case when v_hour >= 19 then 3 else 2 end) then return; end if;

  if v_set.flame and v_hour >= 19 and not exists (select 1 from public.notifications n
      where n.user_id = p_user and n.kind = 'flamme' and n.source_key = v_today::text) then
    perform private.ensure_program(p_user, v_today);
    select * into v_streak from private.streak(p_user);
    if v_streak.current > 0 and not v_streak.done_today and not v_today = any (private.rest_days(p_user)) then
      kind := 'flamme'; keys := array[v_today::text];
      payload := jsonb_build_object('jours', v_streak.current, 'joker', v_streak.jokers > 0);
      return;
    end if;
  end if;

  if v_set.versus then
    select array_agg(x.id::text), array_agg(distinct p.username), count(*) filter (where x.raid) into keys, v_from, v_count
      from (
        select c.id, c.created_by, false as raid
          from public.challenges c join public.challenge_members m on m.challenge_id = c.id and m.user_id = p_user
          where c.status = 'propose' and c.created_by <> p_user and c.created_at > now() - interval '48 hours'
        union all
        select r.id, r.created_by, true
          from public.raids r join public.raid_members m on m.raid_id = r.id and m.user_id = p_user
          where r.status = 'recrute' and m.answer = 'invite' and r.created_at > now() - interval '48 hours'
      ) x join public.profiles p on p.id = x.created_by
      where not exists (select 1 from public.notifications n
        where n.user_id = p_user and n.kind = 'defi' and n.source_key = x.id::text);
    if keys is not null then
      kind := 'defi'; payload := jsonb_build_object('de', to_jsonb(v_from), 'nombre', cardinality(keys), 'raid', v_count = cardinality(keys));
      return;
    end if;
  end if;

  if v_set.nudges and not v_today = any (private.active_days(p_user)) then
    select array_agg(u.sender::text || ':' || u.day), array_agg(p.username order by u.created_at) into keys, v_from
      from public.nudges u join public.profiles p on p.id = u.sender
      where u.receiver = p_user and u.day = v_today and private.are_friends(u.sender, p_user)
        and not exists (select 1 from public.notifications n
          where n.user_id = p_user and n.kind = 'coup' and n.source_key = u.sender::text || ':' || u.day);
    if keys is not null then
      kind := 'coup'; payload := jsonb_build_object('de', to_jsonb(v_from));
      return;
    end if;
  end if;

  if v_set.proofs then
    select array_agg(x.id::text), array_agg(distinct p.username), count(*) filter (where x.versus)
      into keys, v_from, v_count
      from (
        select id, user_id, false as versus from public.proofs
          where reviewer_id = p_user and status = 'en_attente' and created_at > now() - interval '24 hours'
        union all
        select id, user_id, true from public.challenge_proofs
          where reviewer_id = p_user and status = 'en_attente' and created_at > now() - interval '24 hours'
      ) x join public.profiles p on p.id = x.user_id
      where not exists (select 1 from public.notifications n
        where n.user_id = p_user and n.kind = 'preuve' and n.source_key = x.id::text);
    if keys is not null then
      kind := 'preuve';
      payload := jsonb_build_object('de', to_jsonb(v_from), 'nombre', cardinality(keys), 'versus', v_count = cardinality(keys));
      return;
    end if;
  end if;

  -- Le matin seulement, et plus rien après deux semaines sans jouer : une relance sans fin fait désinstaller.
  if v_set.quests and v_hour < 12
    and not exists (select 1 from public.notifications n
      where n.user_id = p_user and n.kind = 'quetes' and n.source_key = v_today::text)
    and (v_onboarded > now() - interval '14 days' or exists (select 1 from public.quests q
      where q.user_id = p_user and q.quest_date > v_today - 14 and q.status in ('en_attente', 'validee')))
    -- Déjà commencé : le joueur n'a pas besoin de rappel.
    and not exists (select 1 from public.quests q where q.user_id = p_user and q.quest_date = v_today and q.status <> 'a_faire')
  then
    v_program := private.ensure_program(p_user, v_today);
    select count(*) into v_count from public.quests q where q.user_id = p_user and q.quest_date = v_today and q.source::text <> 'surprise';
    -- Les quêtes du programme ne sont créées qu'à l'ouverture de l'application.
    if not exists (select 1 from public.quests q where q.user_id = p_user and q.quest_date = v_today and q.source = 'programme') then
      v_count := v_count + (select count(*) from public.program_items i join public.programs g on g.id = i.program_id
        where g.id = v_program and i.day = v_today - g.starts_on + 1);
    end if;
    if v_count > 0 then
      kind := 'quetes'; keys := array[v_today::text]; payload := jsonb_build_object('nombre', v_count);
    end if;
  end if;
end $$;

-- ───────────── Droits et RLS ─────────────

revoke all on public.nudges, public.surprises, public.rewards, public.chests from anon, authenticated;
grant select on public.rewards, public.chests to authenticated;
grant all on public.nudges, public.surprises, public.rewards, public.chests to service_role;
alter table public.nudges enable row level security;
alter table public.surprises enable row level security;
alter table public.rewards enable row level security;
alter table public.chests enable row level security;
create policy "récompenses" on public.rewards for select to authenticated using (true);
create policy "soi" on public.chests for select to authenticated using (user_id = (select auth.uid()));

revoke execute on function private.week_of(date), private.chest_days(uuid, date), private.open_surprise(uuid), private.welcome_back(uuid)
  from public, anon, authenticated;
revoke execute on function public.nudge_friend(uuid), public.nudge_status(), public.my_nudges(), public.chest_status(), public.open_chest(),
  public.wear_rewards(text, text), public.save_notification_settings(boolean, boolean, boolean, boolean, smallint, smallint, boolean) from public, anon;
grant execute on function public.nudge_friend(uuid), public.nudge_status(), public.my_nudges(), public.chest_status(), public.open_chest(),
  public.wear_rewards(text, text), public.save_notification_settings(boolean, boolean, boolean, boolean, smallint, smallint, boolean) to authenticated;

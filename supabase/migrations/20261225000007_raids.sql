-- RYZELFit, étape 5 (seconde partie) : raids contre un boss, de deux à cinq joueurs.
-- Rien de plus à filmer : chaque preuve validée, quête ou versus, frappe aussi le boss.
-- Ordre des verrous : la preuve d'abord, le raid ensuite.

create table public.raid_bosses (
  id text primary key,
  name text not null,
  factor numeric not null check (factor > 0),
  position smallint not null
);
insert into public.raid_bosses (id, name, factor, position) values
  ('loup', 'Le Loup des cendres', 0.7, 1),
  ('golem', 'Le Golem de basalte', 1, 2),
  ('hydre', 'L''Hydre de braise', 1.4, 3);

-- Points d'une journée type, mesurés sur les programmes de chaque niveau.
create table public.raid_levels (level public.niveau primary key, daily smallint not null check (daily > 0));
insert into public.raid_levels values ('debutant', 55), ('intermediaire', 115), ('avance', 230);

create table public.raids (
  id uuid primary key default gen_random_uuid(),
  created_by uuid references public.profiles (id) on delete set null,
  boss_id text not null references public.raid_bosses (id),
  days smallint not null check (days in (3, 5, 7)),
  status text not null default 'recrute' check (status in ('recrute', 'en_cours', 'gagne', 'perdu', 'annule')),
  -- Fixés au départ, quand l'équipe est connue.
  hp integer check (hp > 0),
  damage integer not null default 0,
  created_at timestamptz not null default now(),
  starts_at timestamptz,
  ends_at timestamptz,
  finished_at timestamptz
);

create table public.raid_members (
  raid_id uuid not null references public.raids (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  -- Copié ici : deux équipiers ne sont pas forcément alliés et ne voient pas leurs profils.
  username text not null,
  answer text not null default 'invite' check (answer in ('invite', 'accepte', 'refuse')),
  daily smallint not null,
  damage integer not null default 0,
  primary key (raid_id, user_id)
);
create index on public.raid_members (user_id);

create table public.raid_hits (
  raid_id uuid not null references public.raids (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  source_key text not null unique,
  points integer not null check (points > 0),
  hit_on date not null
);
create index on public.raid_hits (raid_id, user_id, hit_on);

alter table public.xp_events drop constraint xp_events_reason_check;
alter table public.xp_events add constraint xp_events_reason_check check (reason in ('quete', 'journee', 'versus', 'raid'));
alter table public.user_badges drop constraint user_badges_badge_check;
alter table public.user_badges add constraint user_badges_badge_check check (badge in
  ('premiere', 'parfaite', 'leve_tot', 'flamme_7', 'flamme_30', 'duo_7', 'juge_10', 'phenix', 'centurion', 'boss_5'));

-- ───────────── Fonctions internes ─────────────

create function private.in_raid(p_raid uuid, p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.raid_members where raid_id = p_raid and user_id = p_user);
$$;

-- Une semaine laisse deux jours de repos, cinq jours en laissent un.
create function private.raid_effort(p_days integer) returns integer
language sql immutable set search_path = '' as $$ select case p_days when 7 then 5 when 5 then 4 else 3 end $$;

-- Un raid à la fois. Un boss tombé en avance n'ouvre pas le suivant avant la date prévue :
-- c'est ce qui limite l'XP des raids.
create function private.check_free(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_raid public.raids;
begin
  perform pg_advisory_xact_lock(hashtextextended('raid' || p_user::text, 0));
  select r.* into v_raid from public.raids r join public.raid_members m on m.raid_id = r.id
    where m.user_id = p_user and m.answer = 'accepte'
      and (r.status in ('recrute', 'en_cours') or (r.status = 'gagne' and r.ends_at > now())) limit 1;
  if not found then return; end if;
  if v_raid.status = 'gagne' then raise exception 'Ton équipe vient de vaincre un boss. Le prochain raid s''ouvre à la fin prévue de celui-ci.'; end if;
  raise exception 'Tu as déjà un raid ouvert. Termine-le d''abord.';
end $$;

create function private.start_raid(p_raid uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.raid_members where raid_id = p_raid and answer = 'accepte') < 2 then
    update public.raids set status = 'annule', finished_at = now() where id = p_raid and status = 'recrute';
    return;
  end if;
  update public.raids r set status = 'en_cours', starts_at = now(), ends_at = now() + make_interval(hours => 24 * r.days),
    hp = greatest(1, round((select sum(m.daily) from public.raid_members m where m.raid_id = r.id and m.answer = 'accepte')
      * private.raid_effort(r.days) * (select b.factor from public.raid_bosses b where b.id = r.boss_id)))
    where r.id = p_raid and r.status = 'recrute';
end $$;

-- Départ ou annulation après 48 h, victoire dès que le boss tombe, défaite à la fin.
create function private.settle_raid(p_raid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_raid public.raids;
begin
  select * into v_raid from public.raids where id = p_raid for update;
  if not found then return; end if;
  if v_raid.status = 'recrute' then
    if v_raid.created_at < now() - interval '48 hours' then perform private.start_raid(p_raid); end if;
    return;
  end if;
  if v_raid.status <> 'en_cours' then return; end if;
  if v_raid.damage >= v_raid.hp then
    update public.raids set status = 'gagne', finished_at = now() where id = p_raid;
    -- Il faut avoir frappé au moins une fois pour partager la récompense.
    insert into public.xp_events (user_id, amount, reason, source_key)
      select user_id, 100, 'raid', p_raid::text from public.raid_members
      where raid_id = p_raid and answer = 'accepte' and damage > 0 order by user_id
      on conflict do nothing;
  elsif v_raid.ends_at <= now() and not exists (
    -- Une vidéo filmée à temps peut encore achever le boss.
    select 1 from public.raid_members m join (
      select user_id, status, created_at from public.proofs union all select user_id, status, created_at from public.challenge_proofs
    ) p on p.user_id = m.user_id
    where m.raid_id = p_raid and m.answer = 'accepte' and p.status = 'en_attente'
      and p.created_at >= v_raid.starts_at and p.created_at < v_raid.ends_at
  ) then
    update public.raids set status = 'perdu', finished_at = now() where id = p_raid;
  end if;
end $$;

create function private.settle_raids(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  for v_id in select r.id from public.raids r
    where (p_user is null or private.in_raid(r.id, p_user))
      and ((r.status = 'recrute' and r.created_at < now() - interval '48 hours') or (r.status = 'en_cours' and r.ends_at <= now()))
    order by r.id
  loop perform private.settle_raid(v_id); end loop;
end $$;

-- Une répétition retire un point, deux secondes tenues aussi, une minute en retire deux.
create function private.strike(p_user uuid, p_filmed timestamptz, p_unit public.unite, p_done integer, p_key text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_raid uuid; v_day date; v_points integer; v_left integer;
begin
  select r.id into v_raid from public.raids r join public.raid_members m on m.raid_id = r.id
    where m.user_id = p_user and m.answer = 'accepte' and r.status = 'en_cours'
      and p_filmed >= r.starts_at and p_filmed < r.ends_at
    for update of r;
  if not found then return; end if;
  select (p_filmed at time zone timezone)::date into v_day from public.profiles where id = p_user;
  -- Trois journées types par jour au maximum : personne n'abat le boss seul en une séance.
  select 3 * m.daily - coalesce((select sum(h.points) from public.raid_hits h
      where h.raid_id = v_raid and h.user_id = p_user and h.hit_on = v_day), 0)
    into v_left from public.raid_members m where m.raid_id = v_raid and m.user_id = p_user;
  v_points := least(v_left, case p_unit when 'reps' then p_done when 'secondes' then p_done / 2 else p_done * 2 end);
  if v_points <= 0 then return; end if;
  insert into public.raid_hits (raid_id, user_id, source_key, points, hit_on)
    values (v_raid, p_user, p_key, v_points, v_day) on conflict (source_key) do nothing;
  if not found then return; end if;
  update public.raid_members set damage = damage + v_points where raid_id = v_raid and user_id = p_user;
  update public.raids set damage = damage + v_points where id = v_raid;
  perform private.settle_raid(v_raid);
end $$;

create function private.quest_strike() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.strike(new.user_id, new.created_at, (select unit from public.quests where id = new.quest_id), new.reported, 'quete:' || new.id);
  return null;
end $$;
create trigger raid_strike after update of status on public.proofs
  for each row when (old.status = 'en_attente' and new.status = 'validee') execute function private.quest_strike();

create function private.versus_strike() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.strike(new.user_id, new.created_at, (select e.unit from public.challenges c join public.exercises e on e.id = c.exercise_id
    where c.id = new.challenge_id), new.reported, 'versus:' || new.id);
  return null;
end $$;
create trigger raid_strike after update of status on public.challenge_proofs
  for each row when (old.status = 'en_attente' and new.status = 'validee') execute function private.versus_strike();

-- ───────────── Actions du joueur ─────────────

create function public.refresh_raids() returns void
language plpgsql security definer set search_path = '' as $$
begin perform private.settle_raids(private.require_user()); end $$;

create function public.create_raid(p_allies uuid[], p_boss text, p_days smallint) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.require_user(); v_allies uuid[]; v_id uuid;
begin
  select array_agg(distinct a) into v_allies from unnest(p_allies) a where a is not null;
  if coalesce(cardinality(v_allies), 0) not between 1 and 4 then raise exception 'Choisis entre un et quatre alliés.'; end if;
  if exists (select 1 from unnest(v_allies) a where not private.are_friends(v_me, a)) then
    raise exception 'Tu ne peux appeler que tes alliés.';
  end if;
  if (select count(*) from public.profiles where id = any (v_allies || v_me) and onboarded_at is not null) <> cardinality(v_allies) + 1 then
    raise exception 'Un de tes alliés n''a pas encore terminé son inscription.';
  end if;
  if not exists (select 1 from public.raid_bosses where id = p_boss) then raise exception 'Choisis un boss.'; end if;
  if p_days is null or p_days not in (3, 5, 7) then raise exception 'Choisis une durée : 3, 5 ou 7 jours.'; end if;
  perform private.settle_raids(v_me);
  perform private.check_free(v_me);

  insert into public.raids (created_by, boss_id, days) values (v_me, p_boss, p_days) returning id into v_id;
  insert into public.raid_members (raid_id, user_id, username, answer, daily)
    select v_id, p.id, p.username, case when p.id = v_me then 'accepte' else 'invite' end, l.daily
    from public.profiles p join public.raid_levels l on l.level = p.level where p.id = any (v_allies || v_me);
  return v_id;
end $$;

create function public.answer_raid(p_raid uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.require_user(); v_raid public.raids;
begin
  if coalesce(p_accept, false) then
    perform private.settle_raids(v_me);
    perform private.check_free(v_me);
  end if;
  select * into v_raid from public.raids where id = p_raid for update;
  if not found or not exists (select 1 from public.raid_members where raid_id = p_raid and user_id = v_me and answer = 'invite')
    or v_raid.status <> 'recrute' or v_raid.created_at < now() - interval '48 hours' then
    raise exception 'Ce raid n''attend plus ta réponse.';
  end if;
  update public.raid_members set answer = case when coalesce(p_accept, false) then 'accepte' else 'refuse' end
    where raid_id = p_raid and user_id = v_me;
  -- Tout le monde a répondu : on part, ou on renonce si le créateur est seul.
  if not exists (select 1 from public.raid_members where raid_id = p_raid and answer = 'invite') then
    perform private.start_raid(p_raid);
  end if;
end $$;

-- Le créateur part sans attendre les retardataires.
create function public.launch_raid(p_raid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.require_user();
begin
  perform 1 from public.raids where id = p_raid and created_by = v_me and status = 'recrute' for update;
  if not found then raise exception 'Ce raid ne peut plus être lancé.'; end if;
  if (select count(*) from public.raid_members where raid_id = p_raid and answer = 'accepte') < 2 then
    raise exception 'Il faut au moins un allié qui accepte.';
  end if;
  perform private.start_raid(p_raid);
end $$;

create function public.cancel_raid(p_raid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.require_user();
begin
  update public.raids set status = 'annule', finished_at = now() where id = p_raid and created_by = v_me and status = 'recrute';
  if not found then raise exception 'Ce raid ne peut plus être annulé.'; end if;
end $$;

-- ───────────── Fonctions existantes, complétées ─────────────

-- Tâche de nuit : règle aussi les raids.
create or replace function public.settle_expired_proofs() returns integer
language plpgsql security definer set search_path = '' as $$
declare v_proof uuid; v_count integer := 0;
begin
  for v_proof in select id from public.proofs
    where status = 'en_attente' and created_at < now() - interval '24 hours'
  loop perform private.validate_proof(v_proof, true, null); v_count := v_count + 1; end loop;
  v_count := v_count + private.settle_versus(null);
  perform private.settle_raids(null);
  return v_count;
end $$;

-- Ajoute le badge « Tueur de boss ».
create or replace function private.award_badges(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_streak record; v_tz text;
begin
  select * into v_streak from private.streak(p_user);
  select timezone into v_tz from public.profiles where id = p_user;
  insert into public.user_badges (user_id, badge)
  select p_user, b.badge from (values
    ('premiere', exists (select 1 from public.quests where user_id = p_user and status = 'validee')),
    ('centurion', (select count(*) from public.quests where user_id = p_user and status = 'validee') >= 100),
    ('parfaite', exists (select 1 from public.xp_events where user_id = p_user and reason = 'journee')),
    ('leve_tot', exists (select 1 from public.proofs where user_id = p_user and status = 'validee'
        and extract(hour from created_at at time zone v_tz) between 4 and 6)),
    ('flamme_7', v_streak.best >= 7),
    ('flamme_30', v_streak.best >= 30),
    ('duo_7', exists (select 1 from public.friendships f where p_user in (f.user_a, f.user_b)
        and private.duo_streak(f.user_a, f.user_b) >= 7)),
    ('juge_10', (select count(*) from public.proofs where reviewer_id = p_user and reviewed_at is not null and not auto_validated) >= 10),
    ('boss_5', (select count(*) from public.xp_events where user_id = p_user and reason = 'raid') >= 5),
    ('phenix', exists (select 1 from (
        select quest_date - lag(quest_date) over (order by quest_date) as gap
        from (select distinct quest_date from public.quests where user_id = p_user and status = 'validee') x) y where gap >= 7))
  ) as b (badge, won) where b.won
  on conflict do nothing;
end $$;

-- Un appel en raid compte comme un défi reçu.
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
    select count(*) into v_count from public.quests q where q.user_id = p_user and q.quest_date = v_today;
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

revoke all on public.raid_bosses, public.raid_levels, public.raids, public.raid_members, public.raid_hits from anon, authenticated;
grant select on public.raid_bosses, public.raid_levels, public.raids, public.raid_members, public.raid_hits to authenticated;
grant all on public.raid_bosses, public.raid_levels, public.raids, public.raid_members, public.raid_hits to service_role;

revoke execute on function private.in_raid(uuid, uuid), private.raid_effort(integer), private.check_free(uuid), private.start_raid(uuid),
  private.settle_raid(uuid), private.settle_raids(uuid), private.strike(uuid, timestamptz, public.unite, integer, text),
  private.quest_strike(), private.versus_strike() from public, anon, authenticated;
grant execute on function private.in_raid(uuid, uuid) to authenticated;
revoke execute on function public.refresh_raids(), public.create_raid(uuid[], text, smallint), public.answer_raid(uuid, boolean),
  public.launch_raid(uuid), public.cancel_raid(uuid) from public, anon;
grant execute on function public.refresh_raids(), public.create_raid(uuid[], text, smallint), public.answer_raid(uuid, boolean),
  public.launch_raid(uuid), public.cancel_raid(uuid) to authenticated;

alter table public.raid_bosses enable row level security;
alter table public.raid_levels enable row level security;
alter table public.raids enable row level security;
alter table public.raid_members enable row level security;
alter table public.raid_hits enable row level security;
create policy "boss" on public.raid_bosses for select to authenticated using (true);
create policy "niveaux" on public.raid_levels for select to authenticated using (true);
create policy "équipe" on public.raids for select to authenticated using (private.in_raid(id, (select auth.uid())));
create policy "équipe" on public.raid_members for select to authenticated using (private.in_raid(raid_id, (select auth.uid())));
create policy "équipe" on public.raid_hits for select to authenticated using (private.in_raid(raid_id, (select auth.uid())));

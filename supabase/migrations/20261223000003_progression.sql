-- RYZELFit, étape 3 : flammes, badges, classement de la semaine.
-- Les flammes sont recalculées depuis les quêtes : aucun compteur à réparer.

create table public.user_badges (
  user_id uuid not null references public.profiles (id) on delete cascade,
  badge text not null check (badge in ('premiere', 'parfaite', 'leve_tot', 'flamme_7', 'flamme_30', 'duo_7', 'juge_10', 'phenix', 'centurion')),
  earned_at timestamptz not null default now(),
  seen_at timestamptz,
  primary key (user_id, badge)
);

create function private.start_day(p_user uuid) returns date
language sql stable security definer set search_path = '' as $$
  select (onboarded_at at time zone timezone)::date from public.profiles where id = p_user;
$$;

-- Jours 3 et 7 du programme : repos. Même calcul que open_day().
create function private.is_rest(p_start date, d date) returns boolean
language sql immutable set search_path = '' as $$ select (d - p_start) % 7 in (2, 6); $$;

create function private.active_days(p_user uuid) returns date[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct quest_date), '{}') from public.quests
  where user_id = p_user and status in ('en_attente', 'validee');
$$;

-- Flamme personnelle. Un jour actif l'augmente, un repos prévu la garde,
-- un joker (un tous les 7 jours actifs, 2 en réserve) sauve un jour manqué.
create function private.streak(p_user uuid, out current integer, out best integer, out jokers integer, out done_today boolean)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_start date := private.start_day(p_user); v_today date := private.today(p_user);
  v_days date[] := private.active_days(p_user); d date; v_run integer := 0;
begin
  current := 0; best := 0; jokers := 0; done_today := v_today = any (v_days);
  if v_start is null then return; end if;
  d := v_start;
  while d <= v_today loop
    if d = any (v_days) then
      current := current + 1; v_run := v_run + 1; best := greatest(best, current);
      if v_run % 7 = 0 then jokers := least(jokers + 1, 2); end if;
    elsif d = v_today or private.is_rest(v_start, d) then null;
    elsif jokers > 0 and current > 0 then jokers := jokers - 1;
    else current := 0; v_run := 0;
    end if;
    d := d + 1;
  end loop;
end $$;

-- Flamme de duo : les deux doivent avoir fait leur journée (un repos prévu compte).
create function private.duo_streak(a uuid, b uuid) returns integer
language plpgsql stable security definer set search_path = '' as $$
declare
  sa date := private.start_day(a); sb date := private.start_day(b);
  da date[] := private.active_days(a); db date[] := private.active_days(b);
  d date; v_today date := least(private.today(a), private.today(b)); n integer := 0;
begin
  select (created_at at time zone 'UTC')::date into d from public.friendships
    where user_a = least(a, b) and user_b = greatest(a, b);
  if d is null then return 0; end if;
  d := greatest(d, sa, sb);
  while d <= v_today loop
    if (d = any (da) or private.is_rest(sa, d)) and (d = any (db) or private.is_rest(sb, d)) then
      if d = any (da) or d = any (db) then n := n + 1; end if;
    elsif d < v_today then n := 0;
    end if;
    d := d + 1;
  end loop;
  return n;
end $$;

create function private.award_badges(p_user uuid) returns void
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
    ('phenix', exists (select 1 from (
        select quest_date - lag(quest_date) over (order by quest_date) as gap
        from (select distinct quest_date from public.quests where user_id = p_user and status = 'validee') x) y where gap >= 7))
  ) as b (badge, won) where b.won
  on conflict do nothing;
end $$;

-- Flamme du joueur et de ses amis, avec la flamme de duo de chaque amitié.
create function public.get_flames() returns table (user_id uuid, streak integer, best integer, jokers integer, done_today boolean, duo integer)
language plpgsql stable security definer set search_path = '' as $$
declare v_me uuid := private.require_user();
begin
  return query
    select p.id, s.current, s.best, s.jokers, s.done_today,
      case when p.id = v_me then 0 else private.duo_streak(v_me, p.id) end
    from public.profiles p cross join lateral private.streak(p.id) s
    where p.onboarded_at is not null and (p.id = v_me or private.are_friends(p.id, v_me));
end $$;

-- XP gagnée depuis lundi, entre amis seulement.
create function public.week_ranking() returns table (user_id uuid, xp bigint)
language plpgsql stable security definer set search_path = '' as $$
declare v_me uuid := private.require_user(); v_tz text; v_monday timestamptz;
begin
  select timezone into v_tz from public.profiles where id = v_me;
  v_monday := date_trunc('week', now() at time zone v_tz) at time zone v_tz;
  return query
    select p.id, coalesce(sum(e.amount), 0)::bigint from public.profiles p
    left join public.xp_events e on e.user_id = p.id and e.created_at >= v_monday
    where p.onboarded_at is not null and (p.id = v_me or private.are_friends(p.id, v_me))
    group by p.id order by 2 desc, min(p.username);
end $$;

create function public.claim_badges() returns void
language plpgsql security definer set search_path = '' as $$
begin perform private.award_badges(private.require_user()); end $$;

create function public.mark_badges_seen() returns void
language sql security definer set search_path = '' as $$
  update public.user_badges set seen_at = now() where user_id = private.require_user() and seen_at is null;
$$;

revoke all on public.user_badges from anon, authenticated;
grant select on public.user_badges to authenticated;
grant all on public.user_badges to service_role;
alter table public.user_badges enable row level security;
create policy "soi et ses amis" on public.user_badges for select to authenticated
  using (user_id = (select auth.uid()) or private.are_friends(user_id, (select auth.uid())));

revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.are_friends(uuid, uuid) to authenticated;
revoke execute on function public.get_flames(), public.week_ranking(), public.claim_badges(), public.mark_badges_seen() from public, anon;
grant execute on function public.get_flames(), public.week_ranking(), public.claim_badges(), public.mark_badges_seen() to authenticated;

-- Vidéos plus légères : 6 Mo suffisent largement pour 30 secondes à 600 kbit/s.
update storage.buckets set file_size_limit = 6291456 where id = 'preuves';

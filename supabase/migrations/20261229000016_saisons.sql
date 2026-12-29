-- Saisons : un classement par mois entre alliés, qui repart de zéro le 1er. L'XP totale et le rang ne bougent pas.
-- Le mois se compte en UTC pour tous : deux alliés de fuseaux différents voient ainsi le même classement.

create table public.season_results (
  user_id uuid not null references public.profiles (id) on delete cascade,
  month date not null check (month = date_trunc('month', month)::date),
  xp integer not null check (xp >= 0),
  active_days smallint not null check (active_days >= 0),
  -- Place parmi les alliés du moment. Vide si le joueur n'avait personne à affronter ou aucune XP.
  place smallint check (place > 0),
  players smallint not null check (players >= 0),
  regular boolean not null,
  seen_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (user_id, month)
);

create function private.first_season() returns date
language sql immutable set search_path = '' as $$ select date '2027-01-01'; $$;

create function private.this_month() returns date
language sql stable set search_path = '' as $$ select date_trunc('month', now() at time zone 'UTC')::date; $$;

create function private.season_xp(p_user uuid, p_month date) returns integer
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(amount), 0)::integer from public.xp_events
  where user_id = p_user and created_at >= p_month::timestamp at time zone 'UTC'
    and created_at < (p_month + interval '1 month') at time zone 'UTC';
$$;

create function private.season_days(p_user uuid, p_month date) returns integer
language sql stable security definer set search_path = '' as $$
  select count(distinct quest_date)::integer from public.quests
  where user_id = p_user and status in ('en_attente', 'validee')
    and quest_date >= p_month and quest_date < p_month + interval '1 month';
$$;

-- Enregistre les saisons finies du joueur. Le résultat est figé : perdre un allié plus tard n'y change rien.
create function private.close_seasons(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_month date; v_xp integer; v_days integer; v_place integer; v_players integer;
begin
  select greatest(private.first_season(), date_trunc('month', onboarded_at at time zone 'UTC')::date) into v_month
    from public.profiles where id = p_user and onboarded_at is not null;
  while v_month < private.this_month() loop
    if not exists (select 1 from public.season_results where user_id = p_user and month = v_month) then
      v_xp := private.season_xp(p_user, v_month);
      v_days := private.season_days(p_user, v_month);
      -- Un mois sans jouer ne laisse pas de trace.
      if v_xp > 0 or v_days > 0 then
        select count(*) + 1, count(*) filter (where s.xp > v_xp) + 1 into v_players, v_place
          from public.friendships f
          cross join lateral (select private.season_xp(case when f.user_a = p_user then f.user_b else f.user_a end, v_month) as xp) s
          where p_user in (f.user_a, f.user_b) and s.xp > 0;
        insert into public.season_results (user_id, month, xp, active_days, place, players, regular)
          values (p_user, v_month, v_xp, v_days, case when v_xp > 0 and v_players > 1 then v_place end, v_players, v_days >= 12)
          on conflict do nothing;
      end if;
    end if;
    v_month := (v_month + interval '1 month')::date;
  end loop;
end $$;

create function public.claim_seasons() returns void
language plpgsql security definer set search_path = '' as $$
begin perform private.close_seasons(private.require_user()); end $$;

-- Appelée chaque nuit : le classement se fige pour tous au même moment, même pour qui n'ouvre pas l'application.
create function public.close_all_seasons() returns integer
language plpgsql security definer set search_path = '' as $$
declare v_user uuid; v_before integer; v_after integer;
begin
  select count(*) into v_before from public.season_results;
  for v_user in select id from public.profiles where onboarded_at is not null loop
    perform private.close_seasons(v_user);
  end loop;
  select count(*) into v_after from public.season_results;
  return v_after - v_before;
end $$;

-- Classement du mois en cours, entre alliés seulement. Vide avant la première saison.
create function public.season_ranking() returns table (user_id uuid, xp integer, active_days integer, place integer)
language plpgsql stable security definer set search_path = '' as $$
declare v_me uuid := private.require_user(); v_month date := private.this_month();
begin
  if v_month < private.first_season() then return; end if;
  return query
    select x.id, x.xp, x.days, rank() over (order by x.xp desc)::integer
    from (
      select p.id, p.username, private.season_xp(p.id, v_month) as xp, private.season_days(p.id, v_month) as days
      from public.profiles p
      where p.onboarded_at is not null and (p.id = v_me or private.are_friends(p.id, v_me))
    ) x order by x.xp desc, x.username;
end $$;

create function public.mark_seasons_seen() returns void
language sql security definer set search_path = '' as $$
  update public.season_results set seen_at = now() where user_id = private.require_user() and seen_at is null;
$$;

-- ───────────── Droits et RLS ─────────────

revoke all on public.season_results from anon, authenticated;
grant select on public.season_results to authenticated;
grant all on public.season_results to service_role;
alter table public.season_results enable row level security;
create policy "soi" on public.season_results for select to authenticated using (user_id = (select auth.uid()));

revoke execute on function private.first_season(), private.this_month(), private.season_xp(uuid, date),
  private.season_days(uuid, date), private.close_seasons(uuid) from public, anon, authenticated;
revoke execute on function public.claim_seasons(), public.season_ranking(), public.mark_seasons_seen(), public.close_all_seasons()
  from public, anon, authenticated;
grant execute on function public.claim_seasons(), public.season_ranking(), public.mark_seasons_seen() to authenticated;
grant execute on function public.close_all_seasons() to service_role;

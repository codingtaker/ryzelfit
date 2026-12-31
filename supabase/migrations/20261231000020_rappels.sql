-- Rappels réguliers : le matin, à l'heure habituelle du joueur, le soir pour la flamme, puis une dernière alerte.
-- Après quatre jours d'absence, des relances de plus en plus rares. Cinq messages par jour au maximum.

alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('quetes', 'preuve', 'flamme', 'defi', 'surprise', 'coup', 'ami', 'quete_ami', 'boss', 'saison', 'rappel', 'absence'));

-- La flamme telle qu'elle était un jour donné : comparer hier et aujourd'hui dit ce que la nuit a coûté.
create function private.streak_at(p_user uuid, p_day date, out current integer, out best integer, out jokers integer, out done_today boolean)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_start date := private.start_day(p_user); v_today date := p_day;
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

create or replace function private.streak(p_user uuid, out current integer, out best integer, out jokers integer, out done_today boolean)
language sql stable security definer set search_path = '' as $$
  select s.current, s.best, s.jokers, s.done_today from private.streak_at(p_user, private.today(p_user)) s;
$$;

create or replace function private.next_notification(p_user uuid, out kind text, out keys text[], out payload jsonb)
language plpgsql security definer set search_path = '' as $$
declare
  v_set public.notification_settings; v_tz text; v_onboarded timestamptz;
  v_hour integer; v_today date; v_sent integer; v_program uuid; v_streak record; v_count integer; v_from text[];
  v_days date[]; v_idle integer; v_done boolean; v_rest boolean; v_usual integer; v_before record; v_allies text[];
begin
  select * into v_set from public.notification_settings where user_id = p_user;
  select timezone, onboarded_at into v_tz, v_onboarded from public.profiles where id = p_user;
  if v_set.user_id is null or v_onboarded is null then return; end if;
  v_hour := extract(hour from now() at time zone v_tz);
  v_today := private.today(p_user);
  if v_hour >= v_set.quiet_start or v_hour < v_set.quiet_end then return; end if;

  -- Cinq messages par jour, dont deux gardés pour le soir : la flamme se joue à ce moment-là.
  select count(distinct n.message_id) into v_sent from public.notifications n
    where n.user_id = p_user and (n.sent_at at time zone v_tz)::date = v_today;
  -- Une fois par semaine et pour deux heures : la quête surprise passe avant la réserve du soir.
  if v_sent >= 5 then return; end if;
  if v_set.quests then
    perform private.open_surprise(p_user);
    select array[q.id::text], jsonb_build_object('titre', q.title, 'xp', q.xp, 'minutes', floor(extract(epoch from q.expires_at - now()) / 60))
      into keys, payload from public.quests q
      where q.user_id = p_user and q.source = 'surprise' and q.status = 'a_faire' and q.expires_at > now() + interval '10 minutes'
        and not exists (select 1 from public.notifications n where n.user_id = p_user and n.kind = 'surprise' and n.source_key = q.id::text)
      limit 1;
    if keys is not null then kind := 'surprise'; return; end if;
  end if;
  if v_sent >= (case when v_hour >= 19 then 5 else 3 end) then return; end if;

  -- Où en est le joueur : jours sans jouer, journée faite ou non, repos prévu, flamme.
  v_days := private.active_days(p_user);
  v_done := v_today = any (v_days);
  v_idle := v_today - greatest(private.start_day(p_user), (select max(x) from unnest(v_days) x where x <= v_today));
  if v_idle < 14 then perform private.ensure_program(p_user, v_today); end if;
  v_rest := v_today = any (private.rest_days(p_user));
  select * into v_streak from private.streak(p_user);

  -- La flamme prévient deux fois : à 19 h, puis dans la dernière heure avant les heures calmes.
  if v_set.flame and v_hour >= 19 and v_streak.current > 0 and not v_done and not v_rest then
    kind := 'flamme';
    payload := jsonb_build_object('jours', v_streak.current, 'joker', v_streak.jokers > 0, 'heures', 24 - v_hour);
    if not exists (select 1 from public.notifications n where n.user_id = p_user and n.kind = 'flamme' and n.source_key = v_today::text) then
      keys := array[v_today::text]; payload := payload || jsonb_build_object('moment', 'soir');
      return;
    end if;
    if v_hour >= 20 and v_hour = v_set.quiet_start - 1
      and not exists (select 1 from public.notifications n where n.user_id = p_user and n.kind = 'flamme' and n.source_key = v_today || ':fin')
      -- Alertes trop rapprochées : si celle du soir vient de partir, la seconde n'apporte rien.
      and not exists (select 1 from public.notifications n where n.user_id = p_user and n.kind = 'flamme' and n.sent_at > now() - interval '45 minutes')
    then
      keys := array[v_today || ':fin']; payload := payload || jsonb_build_object('moment', 'fin');
      return;
    end if;
    kind := null; payload := null;
  end if;

  if v_set.versus then
    -- Une demande à la fois par message : recevoir et être accepté ne se disent pas pareil.
    select array_agg(x.key), array_agg(x.username order by x.username) into keys, v_from
      from (
        select r.sender::text || ':' || extract(epoch from r.created_at) as key, p.username
          from public.friend_requests r join public.profiles p on p.id = r.sender
          where r.receiver = p_user and r.status = 'attente' and p.onboarded_at is not null and r.created_at > now() - interval '7 days'
      ) x where not exists (select 1 from public.notifications n where n.user_id = p_user and n.kind = 'ami' and n.source_key = x.key);
    if keys is not null then
      kind := 'ami'; payload := jsonb_build_object('de', to_jsonb(v_from), 'accepte', false);
      return;
    end if;
    select array_agg(x.key), array_agg(x.username order by x.username) into keys, v_from
      from (
        select 'oui:' || r.receiver || ':' || extract(epoch from r.accepted_at) as key, p.username
          from public.friend_requests r join public.profiles p on p.id = r.receiver
          where r.sender = p_user and r.status = 'acceptee' and r.accepted_at > now() - interval '48 hours'
            and private.are_friends(r.sender, r.receiver)
      ) x where not exists (select 1 from public.notifications n where n.user_id = p_user and n.kind = 'ami' and n.source_key = x.key);
    if keys is not null then
      kind := 'ami'; payload := jsonb_build_object('de', to_jsonb(v_from), 'accepte', true);
      return;
    end if;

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

    -- Une quête prévue sur plusieurs dates ne s'annonce qu'une fois.
    select array_agg(q.id::text), array_agg(distinct p.username), count(distinct (q.created_by, q.title)),
        jsonb_build_object('titre', min(q.title), 'aujourdhui', min(q.quest_date) = v_today)
      into keys, v_from, v_count, payload
      from public.quests q join public.profiles p on p.id = q.created_by
      where q.user_id = p_user and q.source = 'ami' and q.status = 'a_faire' and q.quest_date >= v_today
        and q.created_at > now() - interval '48 hours' and private.are_friends(q.created_by, p_user)
        and not exists (select 1 from public.notifications n
          where n.user_id = p_user and n.kind = 'quete_ami' and n.source_key = q.id::text);
    if keys is not null then
      kind := 'quete_ami'; payload := payload || jsonb_build_object('de', to_jsonb(v_from), 'nombre', v_count);
      return;
    end if;

    -- Le boss n'a plus qu'un cinquième de ses forces : une seule alerte par raid.
    select array[r.id::text], jsonb_build_object('boss', b.name, 'reste', ceil(100.0 * (r.hp - r.damage) / r.hp))
      into keys, payload
      from public.raids r join public.raid_members m on m.raid_id = r.id join public.raid_bosses b on b.id = r.boss_id
      where m.user_id = p_user and m.answer = 'accepte' and r.status = 'en_cours' and r.ends_at > now()
        and r.damage < r.hp and (r.hp - r.damage) * 5 <= r.hp
        and not exists (select 1 from public.notifications n
          where n.user_id = p_user and n.kind = 'boss' and n.source_key = r.id::text)
      limit 1;
    if keys is not null then kind := 'boss'; return; end if;

    -- Saison finie : une annonce, seulement s'il y a une place ou un badge à découvrir, et pas encore vus.
    select array[r.month::text], jsonb_build_object('mois', r.month, 'place', r.place, 'joueurs', r.players, 'regulier', r.regular)
      into keys, payload
      from public.season_results r
      where r.user_id = p_user and r.seen_at is null and (r.place is not null or r.regular)
        and r.month = (private.this_month() - interval '1 month')::date and r.created_at > now() - interval '3 days'
        and not exists (select 1 from public.notifications n
          where n.user_id = p_user and n.kind = 'saison' and n.source_key = r.month::text);
    if keys is not null then kind := 'saison'; return; end if;
    payload := null;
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
        select r.id, r.user_id, false as versus from public.proofs r join public.proof_judges j on j.proof_id = r.id
          where j.user_id = p_user and j.vote is null and r.status = 'en_attente' and r.created_at > now() - interval '24 hours'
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

  -- ── Rappels : seulement tant que la journée n'est pas faite. ──
  if v_done then return; end if;
  select array_agg(x.username order by x.username) into v_allies from (
    select p.username from public.friendships s
      join public.profiles p on p.id = case when s.user_a = p_user then s.user_b else s.user_a end
      where p_user in (s.user_a, s.user_b) and private.today(p.id) = any (private.active_days(p.id))
  ) x;
  -- L'heure habituelle du joueur, d'après ses dernières vidéos. Sans habitude connue : 17 h.
  select least(18, greatest(12, coalesce(percentile_disc(0.5) within group (order by extract(hour from r.created_at at time zone v_tz)), 17)))
    into v_usual from public.proofs r where r.user_id = p_user and r.created_at > now() - interval '21 days';

  -- Parti depuis quatre jours : des relances de plus en plus rares, puis le silence.
  if v_idle >= 4 and v_streak.current = 0 then
    if v_set.quests and v_idle in (4, 6, 9, 14, 21, 30) and v_hour >= v_usual
      and not exists (select 1 from public.notifications n where n.user_id = p_user and n.kind = 'absence' and n.source_key = v_today::text) then
      kind := 'absence'; keys := array[v_today::text];
      payload := jsonb_build_object('jours', v_idle, 'allies', coalesce(to_jsonb(v_allies), '[]'));
    end if;
    return;
  end if;

  if v_hour < 12 then
    if exists (select 1 from public.notifications n where n.user_id = p_user
      and ((n.kind = 'quetes' and n.source_key = v_today::text) or (n.kind = 'flamme' and n.source_key = v_today || ':matin'))) then return; end if;
    -- Hier a coûté la flamme, ou un joker : c'est la nouvelle du matin.
    if v_set.flame and v_idle > 0 then
      select * into v_before from private.streak_at(p_user, v_today - 1);
      if v_before.current >= 2 and (v_streak.current = 0 or v_streak.jokers < v_before.jokers) then
        kind := 'flamme'; keys := array[v_today || ':matin'];
        payload := jsonb_build_object('jours', v_before.current, 'joker', v_streak.jokers > 0, 'heures', 24 - v_hour,
          'moment', case when v_streak.current = 0 then 'eteinte' else 'joker' end);
        return;
      end if;
    end if;
    if not v_set.quests or v_rest then return; end if;
    select count(*) into v_count from public.quests q where q.user_id = p_user and q.quest_date = v_today and q.source::text <> 'surprise';
    -- Les quêtes du programme ne sont créées qu'à l'ouverture de l'application.
    if not exists (select 1 from public.quests q where q.user_id = p_user and q.quest_date = v_today and q.source = 'programme') then
      v_program := private.ensure_program(p_user, v_today);
      v_count := v_count + (select count(*) from public.program_items i join public.programs g on g.id = i.program_id
        where g.id = v_program and i.day = v_today - g.starts_on + 1);
    end if;
    if v_count > 0 then
      kind := 'quetes'; keys := array[v_today::text]; payload := jsonb_build_object('nombre', v_count, 'jours', v_streak.current);
    end if;
    return;
  end if;

  -- À l'heure habituelle. Le soir, la flamme a son propre message : celui-ci s'adresse à qui n'en a plus.
  if v_set.quests and not v_rest and v_hour >= v_usual and (v_hour < 19 or v_streak.current = 0) then
    keys := array[v_today || case when v_hour < 19 then '' else ':soir' end];
    if exists (select 1 from public.notifications n where n.user_id = p_user and n.kind = 'rappel' and n.source_key = keys[1]) then
      keys := null; return;
    end if;
    kind := 'rappel';
    payload := jsonb_build_object('jours', v_streak.current, 'soir', v_hour >= 19, 'allies', coalesce(to_jsonb(v_allies), '[]'));
  end if;
end $$;

-- ───────────── Témoin du réveil ─────────────
-- Sans lui, un réveil en panne ne se voit nulle part.

alter table private.scheduler add column last_seen timestamptz;

create or replace function public.check_scheduler(p_token text) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
begin
  update private.scheduler set last_seen = now() where token = p_token;
  return found;
end $$;

create function public.last_reminder_check() returns timestamptz
language sql stable security definer set search_path = '' as $$ select last_seen from private.scheduler; $$;

revoke execute on function private.streak_at(uuid, date) from public, anon, authenticated;
revoke execute on function public.last_reminder_check() from public, anon;
grant execute on function public.last_reminder_check() to authenticated;

-- Reprogrammé sous le même nom : sans effet s'il tourne déjà, réparé s'il manquait.
do $$
begin
  if (select count(*) from pg_catalog.pg_available_extensions where name in ('pg_cron', 'pg_net')) = 2 then
    create extension if not exists pg_cron with schema pg_catalog;
    create extension if not exists pg_net with schema extensions;
    perform cron.schedule('ryzelfit-notifications', '*/15 * * * *', $job$
      select net.http_post(url := s.url, headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || s.token),
        timeout_milliseconds := 30000)
      from private.scheduler s where exists (select 1 from public.push_subscriptions)
    $job$);
  end if;
end $$;

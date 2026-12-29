-- Une alerte de plus : le résultat de la saison, au début du mois suivant.
-- Elle suit le réglage « Alliés et raids », les heures calmes et le plafond du jour.

alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('quetes', 'preuve', 'flamme', 'defi', 'surprise', 'coup', 'ami', 'quete_ami', 'boss', 'saison'));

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

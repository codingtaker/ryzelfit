-- Une preuve peut partir à plusieurs alliés. Tous doivent la valider ; un seul refus la refuse.
-- Sans réponse sous 24 heures, elle est acceptée, comme avant.
-- proofs.reviewer_id garde le premier juge ; la liste complète est dans proof_judges.

create table public.proof_judges (
  proof_id uuid not null references public.proofs (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  -- Vide : pas encore de réponse.
  vote boolean,
  voted_at timestamptz,
  primary key (proof_id, user_id)
);
create index proof_judges_user on public.proof_judges (user_id);

insert into public.proof_judges (proof_id, user_id, vote, voted_at)
  select id, reviewer_id, case when auto_validated then null when status::text = 'validee' then true when status::text = 'refusee' then false end,
    case when auto_validated then null else reviewed_at end
  from public.proofs where reviewer_id is not null;

create function private.first_judge() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.proof_judges (proof_id, user_id) values (new.id, new.reviewer_id) on conflict do nothing;
  return null;
end $$;
create trigger first_judge after insert on public.proofs
  for each row when (new.reviewer_id is not null) execute function private.first_judge();

create function private.is_judge(p_proof uuid, p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.proof_judges where proof_id = p_proof and user_id = p_user);
$$;

-- Un juge s'en va avant d'avoir répondu. S'il était seul, `p_accept` dit si la preuve est acceptée ou retirée.
create function private.drop_judge(p_proof uuid, p_user uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_other uuid;
begin
  perform 1 from public.proofs where id = p_proof and status = 'en_attente' for update;
  if not found then return; end if;
  if not exists (select 1 from public.proof_judges where proof_id = p_proof and user_id = p_user and vote is null) then return; end if;
  select user_id into v_other from public.proof_judges where proof_id = p_proof and user_id <> p_user order by vote nulls first limit 1;
  if v_other is null then
    if p_accept then perform private.validate_proof(p_proof, true, null); else perform private.withdraw_quest_proof(p_proof); end if;
    return;
  end if;
  delete from public.proof_judges where proof_id = p_proof and user_id = p_user;
  update public.proofs set reviewer_id = v_other where id = p_proof and reviewer_id = p_user;
  if not exists (select 1 from public.proof_judges where proof_id = p_proof and vote is null) then
    perform private.validate_proof(p_proof, false, null);
  end if;
end $$;

create or replace function public.review_proof(p_proof uuid, p_accept boolean, p_reaction text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.require_user(); v_quest uuid;
begin
  -- Le verrou évite que deux derniers juges s'attendent l'un l'autre.
  perform 1 from public.proofs where id = p_proof and status = 'en_attente' for update;
  if not found then raise exception 'Cette preuve a déjà été jugée.'; end if;
  update public.proof_judges set vote = p_accept, voted_at = now() where proof_id = p_proof and user_id = v_me and vote is null;
  if not found then raise exception 'Cette preuve a déjà été jugée.'; end if;
  if not p_accept then
    update public.proofs set status = 'refusee', reaction = p_reaction, reviewed_at = now()
      where id = p_proof returning quest_id into v_quest;
    update public.quests set status = 'refusee' where id = v_quest;
  elsif exists (select 1 from public.proof_judges where proof_id = p_proof and vote is null) then
    update public.proofs set reaction = coalesce(p_reaction, reaction) where id = p_proof;
  else
    perform private.validate_proof(p_proof, false, coalesce(p_reaction, (select reaction from public.proofs where id = p_proof)));
  end if;
end $$;

-- `p_challenge` : les juges reçoivent aussi la même quête, à faire aujourd'hui.
create function public.submit_group_proof(p_quest uuid, p_path text, p_reported integer, p_reviewers uuid[], p_challenge boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.require_user(); v_judges uuid[]; v_quest public.quests; v_id uuid; v_judge uuid;
begin
  select array_agg(distinct x) into v_judges from unnest(p_reviewers) x where x is not null;
  if coalesce(cardinality(v_judges), 0) not between 1 and 30 then raise exception 'Choisis un ami pour valider ta preuve.'; end if;
  select * into v_quest from public.quests where id = p_quest and user_id = v_me for update;
  if not found then raise exception 'Quête introuvable.'; end if;
  -- Renvoi après une coupure : tout est déjà enregistré.
  select id into v_id from public.proofs where path = p_path and user_id = v_me;
  if found then return v_id; end if;
  -- Un allié parti entre-temps ne bloque pas les autres.
  select array_agg(x) into v_judges from unnest(v_judges) x where private.are_friends(v_me, x);
  if v_judges is null then raise exception 'Choisis un ami pour valider ta preuve.'; end if;

  v_id := public.submit_proof(p_quest, p_path, p_reported, v_judges[1]);
  insert into public.proof_judges (proof_id, user_id) select v_id, x from unnest(v_judges) x on conflict do nothing;

  if p_challenge then
    foreach v_judge in array v_judges loop
      -- Journée déjà pleine, ou même quête déjà envoyée : on n'ajoute rien, la preuve part quand même.
      insert into public.quests (user_id, created_by, source, title, instruction, sets, target, unit, xp, quest_date, exercise_id)
        select v_judge, v_me, 'ami', v_quest.title, v_quest.instruction, v_quest.sets, v_quest.target, v_quest.unit,
          least(v_quest.xp, 30), private.today(v_judge), v_quest.exercise_id
        where (select count(*) from public.quests q where q.user_id = v_judge and q.quest_date = private.today(v_judge) and q.source <> 'programme') < 5
          and not exists (select 1 from public.quests q where q.user_id = v_judge and q.created_by = v_me
            and q.title = v_quest.title and q.quest_date = private.today(v_judge));
    end loop;
  end if;
  return v_id;
end $$;

-- Les vidéos qui attendent ma réponse.
create function public.my_reviews() returns table (id uuid, path text, reported integer, gesture text, user_id uuid, quest jsonb, judges integer, yes integer)
language sql stable security definer set search_path = '' as $$
  select p.id, p.path, p.reported, p.gesture, p.user_id, to_jsonb(q),
    (select count(*) from public.proof_judges x where x.proof_id = p.id)::integer,
    (select count(*) from public.proof_judges x where x.proof_id = p.id and x.vote)::integer
  from public.proof_judges j join public.proofs p on p.id = j.proof_id join public.quests q on q.id = p.quest_id
  where j.user_id = private.require_user() and j.vote is null and p.status = 'en_attente' order by p.created_at;
$$;
create function public.review_count() returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::integer from public.proof_judges j join public.proofs p on p.id = j.proof_id
  where j.user_id = private.require_user() and j.vote is null and p.status = 'en_attente';
$$;

-- Où en sont mes preuves envoyées.
create function public.my_votes() returns table (quest_id uuid, judges integer, yes integer)
language sql stable security definer set search_path = '' as $$
  select p.quest_id, count(*)::integer, (count(*) filter (where j.vote))::integer
  from public.proofs p join public.proof_judges j on j.proof_id = p.id
  where p.user_id = private.require_user() and p.status = 'en_attente' group by p.quest_id;
$$;

-- ───────────── Fonctions existantes, étendues à plusieurs juges ─────────────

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
    ('juge_10', (select count(*) from public.proof_judges where user_id = p_user and vote is not null) >= 10),
    ('boss_5', (select count(*) from public.xp_events where user_id = p_user and reason = 'raid') >= 5),
    ('phenix', exists (select 1 from (
        select quest_date - lag(quest_date) over (order by quest_date) as gap
        from (select distinct quest_date from public.quests where user_id = p_user and status = 'validee') x) y where gap >= 7))
  ) as b (badge, won) where b.won
  on conflict do nothing;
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
  elsif p_player is null or not private.are_friends(v_me, p_player) then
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

create or replace function private.close_account() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  for v_id in select r.id from public.raids r join public.raid_members m on m.raid_id = r.id
    where m.user_id = old.id and r.status in ('recrute', 'en_cours') order by r.id
  loop perform private.leave_raid(v_id, old.id); end loop;
  update public.challenges c set status = 'annule'
    where c.status in ('propose', 'en_cours') and private.in_challenge(c.id, old.id);
  -- Les vidéos qui attendaient son verdict sont acceptées, comme après 24 heures sans réponse.
  for v_id in select p.id from public.proofs p where p.status = 'en_attente' and private.is_judge(p.id, old.id) order by p.created_at
  loop perform private.drop_judge(v_id, old.id, true); end loop;
  for v_id in select id from public.challenge_proofs where reviewer_id = old.id and status = 'en_attente' order by created_at
  loop perform private.validate_versus_proof(v_id, true, null); end loop;
  return old;
end $$;

create or replace function public.block_player(p_player uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.require_user(); v_id uuid;
begin
  -- Même verrou que accept_invite : un lien ouvert au même instant ne recrée pas l'alliance.
  perform pg_advisory_xact_lock(hashtextextended('allies' || least(v_me, p_player)::text || greatest(v_me, p_player)::text, 0));
  if p_player is null or not private.are_friends(v_me, p_player) then raise exception 'Ce joueur n''est plus ton allié.'; end if;
  insert into public.blocks (blocker, blocked, username)
    select v_me, id, coalesce(username, 'Joueur') from public.profiles where id = p_player on conflict do nothing;
  delete from public.friendships where user_a = least(v_me, p_player) and user_b = greatest(v_me, p_player);

  -- Ses vidéos qui attendaient mon verdict : acceptées, son effort ne dépend plus de moi.
  for v_id in select p.id from public.proofs p where p.user_id = p_player and p.status = 'en_attente' and private.is_judge(p.id, v_me) order by p.created_at
  loop perform private.drop_judge(v_id, v_me, true); end loop;
  for v_id in select id from public.challenge_proofs where user_id = p_player and reviewer_id = v_me and status = 'en_attente' order by created_at
  loop perform private.validate_versus_proof(v_id, true, null); end loop;
  -- Les miennes : retirées, et non validées, sinon bloquer rapporterait de l'XP.
  for v_id in select p.id from public.proofs p where p.user_id = v_me and p.status = 'en_attente' and private.is_judge(p.id, p_player)
  loop perform private.drop_judge(v_id, p_player, false); end loop;

  for v_id in select c.id from public.challenges c where c.status in ('propose', 'en_cours')
    and private.in_challenge(c.id, v_me) and private.in_challenge(c.id, p_player) order by c.id
  loop
    perform 1 from public.challenges where id = v_id for update;
    update public.challenge_proofs set status = 'retiree' where challenge_id = v_id and user_id = v_me and status = 'en_attente';
    -- Un versus arrivé à terme garde son vainqueur ; les autres s'arrêtent là.
    perform private.settle_challenge(v_id);
    update public.challenges set status = 'annule' where id = v_id and status in ('propose', 'en_cours');
  end loop;

  for v_id in select r.id from public.raids r where r.status in ('recrute', 'en_cours')
    and private.in_raid(r.id, v_me) and private.in_raid(r.id, p_player) order by r.id
  loop perform private.leave_raid(v_id, v_me); end loop;

  delete from public.quests where user_id = v_me and created_by = p_player and status = 'a_faire';
end $$;

create or replace function public.create_quests(
  p_for uuid[], p_title text, p_sets smallint, p_target smallint,
  p_unit public.unite, p_level public.niveau, p_dates date[]
) returns integer
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.require_user(); v_user uuid; v_date date; v_count integer := 0;
begin
  if coalesce(cardinality(p_for), 0) not between 1 and 30 then raise exception 'Choisis au moins un joueur.'; end if;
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

-- ───────────── Droits et RLS ─────────────

revoke all on public.proof_judges from anon, authenticated;
grant select on public.proof_judges to authenticated;
grant all on public.proof_judges to service_role;
alter table public.proof_judges enable row level security;
create policy "auteur et juges" on public.proof_judges for select to authenticated
  using (user_id = (select auth.uid()) or private.is_judge(proof_id, (select auth.uid()))
    or exists (select 1 from public.proofs p where p.id = proof_id and p.user_id = (select auth.uid())));

revoke execute on function private.first_judge(), private.is_judge(uuid, uuid), private.drop_judge(uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function private.is_judge(uuid, uuid) to authenticated;
revoke execute on function public.submit_group_proof(uuid, text, integer, uuid[], boolean), public.my_reviews(), public.review_count(), public.my_votes() from public, anon;
grant execute on function public.submit_group_proof(uuid, text, integer, uuid[], boolean), public.my_reviews(), public.review_count(), public.my_votes() to authenticated;

drop policy "auteur et validateur" on public.proofs;
create policy "auteur et validateur" on public.proofs for select to authenticated
  using (user_id = (select auth.uid()) or private.is_judge(id, (select auth.uid())));
drop policy "soi, ses amis, son validateur" on public.quests;
create policy "soi, ses amis, son validateur" on public.quests for select to authenticated
  using (user_id = (select auth.uid()) or private.are_friends(user_id, (select auth.uid()))
    or exists (select 1 from public.proofs p where p.quest_id = quests.id and private.is_judge(p.id, (select auth.uid()))));
drop policy "preuves : auteur et validateur" on storage.objects;
create policy "preuves : auteur et validateur" on storage.objects for select to authenticated
  using (bucket_id = 'preuves' and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or exists (select 1 from public.proofs p where p.path = objects.name and private.is_judge(p.id, (select auth.uid()))
      and p.status::text <> 'retiree' and not private.blocked(p.user_id, (select auth.uid())))
  ));

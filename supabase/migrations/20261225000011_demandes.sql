-- Demande d'ami : ouvrir un lien d'invitation envoie une demande, que l'autre accepte ou refuse.
-- Les alliances déjà nouées ne changent pas.

create table public.friend_requests (
  sender uuid not null references public.profiles (id) on delete cascade,
  receiver uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'attente' check (status in ('attente', 'acceptee', 'refusee', 'annulee')),
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  -- Survit à une annulation : annuler puis redemander ne contourne pas un refus.
  refused_at timestamptz,
  primary key (sender, receiver),
  check (sender <> receiver)
);
create index on public.friend_requests (receiver) where status = 'attente';

alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('quetes', 'preuve', 'flamme', 'defi', 'surprise', 'coup', 'ami'));

create function private.lock_pair(a uuid, b uuid) returns void
language sql set search_path = '' as $$
  -- Même clé que block_player : un blocage au même instant l'emporte ou attend.
  select pg_advisory_xact_lock(hashtextextended('allies' || least(a, b)::text || greatest(a, b)::text, 0));
$$;

create function private.become_friends(p_sender uuid, p_receiver uuid) returns void
language sql security definer set search_path = '' as $$
  update public.friend_requests set status = 'acceptee', accepted_at = now(), refused_at = null
    where sender = p_sender and receiver = p_receiver;
  delete from public.friend_requests where sender = p_receiver and receiver = p_sender;
  insert into public.friendships (user_a, user_b)
    values (least(p_sender, p_receiver), greatest(p_sender, p_receiver)) on conflict do nothing;
$$;

-- Le nom ne change pas : l'ancienne version du site reste utilisable pendant la mise en ligne.
drop function public.accept_invite(text);
create function public.accept_invite(p_code text) returns table (host uuid, allied boolean)
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.require_user();
begin
  select i.user_id into host from public.invites i where i.code = p_code;
  if host is null then raise exception 'Ce lien d''invitation n''est plus valable.'; end if;
  if host = v_me then raise exception 'C''est ton propre lien : envoie-le à un ami.'; end if;
  perform private.lock_pair(v_me, host);
  if private.blocked(v_me, host) then raise exception 'Ce lien d''invitation n''est plus valable.'; end if;

  allied := private.are_friends(v_me, host);
  if allied then return next; return; end if;
  -- L'autre m'avait déjà demandé, même si j'avais refusé : ouvrir son lien vaut accord.
  if exists (select 1 from public.friend_requests r where r.sender = host and r.receiver = v_me and r.status in ('attente', 'refusee')) then
    perform private.become_friends(host, v_me);
    allied := true; return next; return;
  end if;

  -- Après un refus, sept jours de silence. Une demande répétée le même jour ne prévient pas deux fois.
  insert into public.friend_requests as r (sender, receiver) values (v_me, host)
    on conflict (sender, receiver) do update set
      status = case when r.refused_at > now() - interval '7 days' then 'refusee' else 'attente' end,
      created_at = case when r.created_at < now() - interval '1 day' then now() else r.created_at end,
      refused_at = case when r.refused_at > now() - interval '7 days' then r.refused_at end
    where r.status <> 'attente' and (r.status <> 'refusee' or r.refused_at <= now() - interval '7 days');
  return next;
end $$;

create function public.answer_request(p_sender uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.require_user();
begin
  if p_sender is null or p_accept is null then raise exception 'Cette demande n''est plus en attente.'; end if;
  perform private.lock_pair(v_me, p_sender);
  perform 1 from public.friend_requests where sender = p_sender and receiver = v_me and status = 'attente' for update;
  if not found or private.blocked(v_me, p_sender) then raise exception 'Cette demande n''est plus en attente.'; end if;
  if p_accept then perform private.become_friends(p_sender, v_me);
  else update public.friend_requests set status = 'refusee', refused_at = now() where sender = p_sender and receiver = v_me; end if;
end $$;

create function public.cancel_request(p_receiver uuid) returns void
language sql security definer set search_path = '' as $$
  update public.friend_requests set status = 'annulee'
    where sender = private.require_user() and receiver = p_receiver and status in ('attente', 'refusee');
$$;

-- Demandes reçues et envoyées. Un refus n'est pas dit à l'expéditeur : sa demande reste « en attente ».
create function public.friend_requests() returns table (player uuid, username text, avatar text, level public.niveau, sent boolean)
language plpgsql stable security definer set search_path = '' as $$
declare v_me uuid := private.require_user();
begin
  return query select p.id, p.username::text, p.avatar, p.level, r.sender = v_me
    from public.friend_requests r join public.profiles p on p.id = case when r.sender = v_me then r.receiver else r.sender end
    where ((r.receiver = v_me and r.status = 'attente') or (r.sender = v_me and r.status in ('attente', 'refusee')))
      and p.onboarded_at is not null
    order by r.created_at;
end $$;

-- ───────────── Fonction existante, complétée ─────────────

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

-- Aucune lecture directe : elle révélerait les refus.
revoke all on public.friend_requests from anon, authenticated;
grant all on public.friend_requests to service_role;
alter table public.friend_requests enable row level security;

revoke execute on function private.lock_pair(uuid, uuid), private.become_friends(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.accept_invite(text), public.answer_request(uuid, boolean), public.cancel_request(uuid), public.friend_requests() from public, anon;
grant execute on function public.accept_invite(text), public.answer_request(uuid, boolean), public.cancel_request(uuid), public.friend_requests() to authenticated;

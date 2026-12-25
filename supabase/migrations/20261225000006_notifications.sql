-- Notifications : la base décide qui prévenir, de quoi et quand. Le serveur ne fait qu'envoyer.
-- Tout se déduit de l'état du jeu : une preuve déjà jugée ne part jamais en notification.

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  -- Le serveur écrit à cette adresse : seuls les services des navigateurs sont acceptés.
  endpoint text not null unique check (char_length(endpoint) <= 1000 and endpoint ~
    '^https://(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)/'),
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{80,100}=*$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_-]{16,40}=*$'),
  created_at timestamptz not null default now()
);
create index on public.push_subscriptions (user_id);

create table public.notification_settings (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  quests boolean not null default true,
  proofs boolean not null default true,
  flame boolean not null default true,
  versus boolean not null default true,
  quiet_start smallint not null default 22 check (quiet_start between 20 and 23),
  quiet_end smallint not null default 7 check (quiet_end between 5 and 10)
);

-- Journal : une ligne par sujet annoncé. Plusieurs sujets peuvent tenir dans un même message.
create table public.notifications (
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('quetes', 'preuve', 'flamme', 'defi')),
  source_key text not null,
  message_id uuid not null,
  sent_at timestamptz not null default now(),
  primary key (user_id, kind, source_key)
);
create index on public.notifications (message_id);

-- ───────────── Côté joueur ─────────────

create function public.save_push(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.require_user();
begin
  -- Un téléphone n'est lié qu'au dernier compte qui l'a activé.
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values (v_me, p_endpoint, p_p256dh, p_auth)
    on conflict (endpoint) do update set user_id = v_me, p256dh = excluded.p256dh, auth = excluded.auth, created_at = now();
  insert into public.notification_settings (user_id) values (v_me) on conflict do nothing;
  -- Cinq appareils au maximum : les plus anciens cèdent la place.
  delete from public.push_subscriptions where user_id = v_me and id not in (
    select id from public.push_subscriptions where user_id = v_me order by created_at desc, (endpoint = p_endpoint) desc limit 5);
end $$;

create function public.remove_push(p_endpoint text) returns void
language sql security definer set search_path = '' as $$
  delete from public.push_subscriptions where endpoint = p_endpoint and user_id = private.require_user();
$$;

create function public.save_notification_settings(
  p_quests boolean, p_proofs boolean, p_flame boolean, p_versus boolean, p_quiet_start smallint, p_quiet_end smallint
) returns void
language sql security definer set search_path = '' as $$
  insert into public.notification_settings (user_id, quests, proofs, flame, versus, quiet_start, quiet_end)
    values (private.require_user(), p_quests, p_proofs, p_flame, p_versus, p_quiet_start, p_quiet_end)
    on conflict (user_id) do update set quests = excluded.quests, proofs = excluded.proofs, flame = excluded.flame,
      versus = excluded.versus, quiet_start = excluded.quiet_start, quiet_end = excluded.quiet_end;
$$;

-- ───────────── Choix du message ─────────────

-- Le message le plus utile pour ce joueur maintenant, ou rien.
create function private.next_notification(p_user uuid, out kind text, out keys text[], out payload jsonb)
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
    select array_agg(c.id::text), array_agg(distinct p.username) into keys, v_from
      from public.challenges c join public.challenge_members m on m.challenge_id = c.id and m.user_id = p_user
      join public.profiles p on p.id = c.created_by
      where c.status = 'propose' and c.created_by <> p_user and c.created_at > now() - interval '48 hours'
        and not exists (select 1 from public.notifications n
          where n.user_id = p_user and n.kind = 'defi' and n.source_key = c.id::text);
    if keys is not null then
      kind := 'defi'; payload := jsonb_build_object('de', to_jsonb(v_from), 'nombre', cardinality(keys));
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

-- Réserve les messages à envoyer, un par joueur et par passage. Sans liste : tous les joueurs abonnés.
create function public.claim_notifications(p_users uuid[] default null)
returns table (message uuid, player uuid, topic text, details jsonb)
language plpgsql security definer set search_path = '' as $$
declare v_user uuid; v_next record;
begin
  if p_users is null then delete from public.notifications n where n.sent_at < now() - interval '7 days'; end if;
  for v_user in select distinct s.user_id from public.push_subscriptions s where p_users is null or s.user_id = any (p_users) loop
    -- Deux passages simultanés ne préviennent pas deux fois.
    continue when not pg_try_advisory_xact_lock(hashtextextended('notification' || v_user::text, 0));
    select * into v_next from private.next_notification(v_user);
    continue when v_next.kind is null;
    message := gen_random_uuid(); player := v_user; topic := v_next.kind; details := v_next.payload;
    insert into public.notifications (user_id, kind, source_key, message_id)
      select v_user, v_next.kind, k, message from unnest(v_next.keys) k;
    return next;
  end loop;
end $$;

-- ───────────── Réveil toutes les 15 minutes ─────────────
-- Le plan gratuit de Vercel n'offre qu'une tâche par jour : c'est donc la base qui réveille le site.

create table private.scheduler (
  only_row boolean primary key default true check (only_row),
  url text not null,
  -- Tiré au sort ici : il ne passe ni par le dépôt, ni par un réglage à recopier.
  token text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')
);
insert into private.scheduler (url) values ('https://ryzelfit.vercel.app/api/cron/notifications');

create function public.check_scheduler(p_token text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.scheduler where token = p_token);
$$;

do $$
begin
  -- Absent d'une base de test : les notifications immédiates marchent quand même.
  if (select count(*) from pg_catalog.pg_available_extensions where name in ('pg_cron', 'pg_net')) = 2 then
    create extension if not exists pg_cron with schema pg_catalog;
    create schema if not exists extensions;
    create extension if not exists pg_net with schema extensions;
    perform cron.schedule('ryzelfit-notifications', '*/15 * * * *', $job$
      select net.http_post(url := s.url, headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || s.token),
        timeout_milliseconds := 30000)
      from private.scheduler s where exists (select 1 from public.push_subscriptions)
    $job$);
  end if;
end $$;

-- ───────────── Droits et RLS ─────────────

revoke all on private.scheduler from public, anon, authenticated;
revoke all on public.push_subscriptions, public.notification_settings, public.notifications from anon, authenticated;
grant select on public.notification_settings to authenticated;
-- Le joueur sait quels appareils sont liés, sans relire leurs clés.
grant select (id, user_id, endpoint, created_at) on public.push_subscriptions to authenticated;
grant all on public.push_subscriptions, public.notification_settings, public.notifications to service_role;

revoke execute on function private.next_notification(uuid) from public, anon, authenticated;
revoke execute on function public.save_push(text, text, text), public.remove_push(text),
  public.save_notification_settings(boolean, boolean, boolean, boolean, smallint, smallint),
  public.claim_notifications(uuid[]), public.check_scheduler(text) from public, anon, authenticated;
grant execute on function public.save_push(text, text, text), public.remove_push(text),
  public.save_notification_settings(boolean, boolean, boolean, boolean, smallint, smallint) to authenticated;
grant execute on function public.claim_notifications(uuid[]), public.check_scheduler(text) to service_role;

alter table public.push_subscriptions enable row level security;
alter table public.notification_settings enable row level security;
alter table public.notifications enable row level security;
create policy "soi" on public.push_subscriptions for select to authenticated using (user_id = (select auth.uid()));
create policy "soi" on public.notification_settings for select to authenticated using (user_id = (select auth.uid()));

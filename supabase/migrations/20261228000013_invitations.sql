-- Envoyer son lien vaut accord : la personne qui l'ouvre et accepte devient un allié aussitôt.
-- Exception : un joueur que l'hôte a refusé, retiré ou bloqué ne revient pas avec un ancien lien. Il envoie une demande.

alter table public.friend_requests add column needs_ok boolean not null default false;
update public.friend_requests r set needs_ok = true
  where r.status = 'refusee' or r.refused_at is not null
    or (r.status = 'acceptee' and not private.are_friends(r.sender, r.receiver));

-- Retirer et bloquer passent tous deux par ici. Un compte effacé n'a plus rien à retenir.
create function private.friendship_ended() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := auth.uid(); v_other uuid;
begin
  if v_me is null or v_me not in (old.user_a, old.user_b) then return null; end if;
  v_other := case when v_me = old.user_a then old.user_b else old.user_a end;
  insert into public.friend_requests (sender, receiver, status, needs_ok)
    select v_other, v_me, 'annulee', true
    where (select count(*) from public.profiles where id in (v_me, v_other)) = 2
    on conflict (sender, receiver) do update set status = 'annulee', needs_ok = true;
  return null;
end $$;
create trigger friendship_ended after delete on public.friendships
  for each row execute function private.friendship_ended();

create or replace function private.become_friends(p_sender uuid, p_receiver uuid) returns void
language sql security definer set search_path = '' as $$
  -- La ligne sert aussi à prévenir l'expéditeur, y compris quand son lien a suffi.
  insert into public.friend_requests (sender, receiver, status, accepted_at) values (p_sender, p_receiver, 'acceptee', now())
    on conflict (sender, receiver) do update set status = 'acceptee', accepted_at = now(), refused_at = null, needs_ok = false;
  delete from public.friend_requests where sender = p_receiver and receiver = p_sender;
  insert into public.friendships (user_a, user_b)
    values (least(p_sender, p_receiver), greatest(p_sender, p_receiver)) on conflict do nothing;
$$;

create function private.link_needs_ok(p_guest uuid, p_host uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.friend_requests where sender = p_guest and receiver = p_host and needs_ok)
    -- L'hôte m'a lui-même demandé depuis : il est d'accord.
    and not exists (select 1 from public.friend_requests where sender = p_host and receiver = p_guest and status in ('attente', 'refusee'));
$$;

-- Ce que la page d'invitation doit proposer. Rien si le lien est périmé ou s'il y a un blocage.
create function public.invite_state(p_code text) returns table (username text, state text)
language sql stable security definer set search_path = '' as $$
  select p.username::text, case
      when p.id = auth.uid() then 'soi'
      when auth.uid() is null then 'accord'
      when private.are_friends(p.id, auth.uid()) then 'allie'
      when private.link_needs_ok(auth.uid(), p.id) then 'demande'
      else 'accord' end
    from public.invites i join public.profiles p on p.id = i.user_id
    where i.code = p_code and p.onboarded_at is not null and not private.blocked(p.id, auth.uid());
$$;

create or replace function public.accept_invite(p_code text) returns table (host uuid, allied boolean)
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
  if not private.link_needs_ok(v_me, host) then
    perform private.become_friends(host, v_me);
    allied := true; return next; return;
  end if;

  -- Après un refus, sept jours de silence. Une demande répétée le même jour ne prévient pas deux fois.
  update public.friend_requests r set
      status = case when r.refused_at > now() - interval '7 days' then 'refusee' else 'attente' end,
      created_at = case when r.created_at < now() - interval '1 day' then now() else r.created_at end,
      refused_at = case when r.refused_at > now() - interval '7 days' then r.refused_at end
    where r.sender = v_me and r.receiver = host
      and r.status <> 'attente' and (r.status <> 'refusee' or r.refused_at <= now() - interval '7 days');
  return next;
end $$;

create or replace function public.answer_request(p_sender uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.require_user();
begin
  if p_sender is null or p_accept is null then raise exception 'Cette demande n''est plus en attente.'; end if;
  perform private.lock_pair(v_me, p_sender);
  perform 1 from public.friend_requests where sender = p_sender and receiver = v_me and status = 'attente' for update;
  if not found or private.blocked(v_me, p_sender) then raise exception 'Cette demande n''est plus en attente.'; end if;
  if p_accept then perform private.become_friends(p_sender, v_me);
  else update public.friend_requests set status = 'refusee', refused_at = now(), needs_ok = true where sender = p_sender and receiver = v_me; end if;
end $$;

revoke execute on function private.friendship_ended(), private.link_needs_ok(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.invite_state(text) from public;
grant execute on function public.invite_state(text) to anon, authenticated;

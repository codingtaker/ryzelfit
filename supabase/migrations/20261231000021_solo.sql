-- Débuter sans allié : la quête se déclare faite, sans vidéo, pour la moitié de l'XP.
-- Un premier allié rapporte un bonus, une seule fois.

alter table public.quests add column solo boolean not null default false;
alter table public.xp_events drop constraint xp_events_reason_check;
alter table public.xp_events add constraint xp_events_reason_check
  check (reason in ('quete', 'journee', 'versus', 'raid', 'retour', 'coffre', 'allie'));

create function public.complete_solo(p_quest uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.require_user(); v_quest public.quests; v_xp integer;
begin
  -- Un appui à la fois : le plafond du jour se compte sans course.
  perform 1 from public.profiles where id = v_me for update;
  if exists (select 1 from public.friendships where v_me in (user_a, user_b)) then
    raise exception 'Tu as un allié : filme-toi, il valide et tu gagnes toute l''XP.';
  end if;
  select * into v_quest from public.quests where id = p_quest and user_id = v_me for update;
  if not found or v_quest.status <> 'a_faire' then raise exception 'Cette quête n''est plus à faire.'; end if;
  if v_quest.quest_date <> private.today(v_me) then raise exception 'Cette quête n''est pas pour aujourd''hui.'; end if;
  if v_quest.expires_at <= now() then raise exception 'Cette quête surprise est terminée.'; end if;
  if (select count(*) from public.quests where user_id = v_me and quest_date = v_quest.quest_date and solo) >= 4 then
    raise exception 'Quatre quêtes en solo par jour au maximum. Repose-toi, tu l''as mérité.';
  end if;

  v_xp := v_quest.xp / 2;
  update public.quests set status = 'validee', solo = true where id = p_quest;
  insert into public.xp_events (user_id, amount, reason, source_key)
    values (v_me, v_xp, 'quete', p_quest::text) on conflict do nothing;
  return v_xp;
end $$;

create function private.first_ally() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Seulement le tout premier : retirer puis reprendre un allié ne rapporte rien.
  insert into public.xp_events (user_id, amount, reason, source_key)
    select u, 50, 'allie', 'premier' from unnest(array[new.user_a, new.user_b]) u
    where (select count(*) from public.friendships f where u in (f.user_a, f.user_b)) = 1
    on conflict do nothing;
  return null;
end $$;

create trigger first_ally after insert on public.friendships
  for each row execute function private.first_ally();

revoke execute on function private.first_ally() from public, anon, authenticated;
revoke execute on function public.complete_solo(uuid) from public, anon;
grant execute on function public.complete_solo(uuid) to authenticated;

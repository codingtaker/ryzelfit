-- Signaler un joueur ou une vidéo. Les signalements se lisent dans Supabase, table reports.

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  -- Un compte effacé ne fait pas disparaître le signalement.
  reporter uuid references public.profiles (id) on delete set null,
  reported uuid references public.profiles (id) on delete set null,
  reported_name text not null,
  reason text not null check (reason in ('nudite', 'violence', 'harcelement', 'mineur', 'triche', 'autre')),
  details text not null default '' check (char_length(details) <= 300),
  -- Copie de la vidéo, gardée trente jours : l'auteur peut effacer l'originale.
  path text,
  created_at timestamptz not null default now(),
  -- À remplir à la main une fois le signalement traité.
  closed_at timestamptz
);
create index on public.reports (reporter, created_at);

-- p_proof est facultatif : la vidéo signalée doit m'avoir été envoyée. Renvoie sa source, à copier par le site.
create function public.report_player(p_player uuid, p_reason text, p_details text, p_proof uuid default null, p_versus boolean default false)
returns table (report uuid, source text)
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.require_user(); v_name text;
begin
  if p_proof is not null then
    if p_versus then select user_id, path into p_player, source from public.challenge_proofs
      where id = p_proof and reviewer_id = v_me and purged_at is null and status::text <> 'retiree';
    else select user_id, path into p_player, source from public.proofs
      where id = p_proof and reviewer_id = v_me and purged_at is null and status::text <> 'retiree'; end if;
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

-- Aucune lecture pour les joueurs : celui qui est signalé ne doit pas l'apprendre.
revoke all on public.reports from anon, authenticated;
grant all on public.reports to service_role;
alter table public.reports enable row level security;
revoke execute on function public.report_player(uuid, text, text, uuid, boolean) from public, anon;
grant execute on function public.report_player(uuid, text, text, uuid, boolean) to authenticated;

import { cache } from "react";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import type { Flames, FriendRequest, GameEvent, Profile } from "@/lib/game";

export const getUserId = cache(async () => {
  const supabase = await supabaseServer();
  const { data } = await supabase.auth.getClaims();
  return data?.claims.sub ?? null;
});

/** Joueur connecté et inscrit, sinon redirection vers l'étape manquante. */
export const requirePlayer = cache(async () => {
  const id = await getUserId();
  if (!id) redirect("/connexion");
  const supabase = await supabaseServer();
  const { data, error } = await supabase.from("profiles")
    .select("id, username, level, timezone, xp, onboarded_at, avatar, title, frame").eq("id", id).single<Profile>();
  if (error) throw new Error(`Profil illisible : ${error.message}`);
  if (!data.onboarded_at) redirect("/bienvenue");
  return { supabase, me: data };
});

export const getFriends = cache(async () => {
  const { supabase, me } = await requirePlayer();
  const { data: links, error } = await supabase.from("friendships").select("user_a, user_b").order("created_at");
  if (error) throw new Error(error.message);
  const ids = links.map((l) => (l.user_a === me.id ? l.user_b : l.user_a));
  if (!ids.length) return [];
  const { data, error: e2 } = await supabase.from("profiles")
    .select("id, username, level, timezone, xp, onboarded_at, avatar, title, frame").in("id", ids).returns<Profile[]>();
  if (e2) throw new Error(e2.message);
  return ids.map((id) => data.find((p) => p.id === id)).filter((p): p is Profile => !!p?.onboarded_at);
});

/** Le défi en cours, le dernier terminé et le prochain. */
export const getEvents = cache(async () => {
  const { supabase } = await requirePlayer();
  const { data, error } = await supabase.from("events").select("*").order("starts_at").returns<GameEvent[]>();
  if (error) throw new Error(error.message);
  const now = Date.now(), from = (e: GameEvent) => Date.parse(e.starts_at), to = (e: GameEvent) => Date.parse(e.ends_at);
  return { current: data.find((e) => from(e) <= now && now < to(e)), last: data.findLast((e) => to(e) <= now), next: data.find((e) => from(e) > now) };
});

export const getRequests = cache(async () => {
  const { supabase } = await requirePlayer();
  const { data, error } = await supabase.rpc("friend_requests");
  if (error) throw new Error(error.message);
  return data as FriendRequest[];
});

export const openDay = cache(async () => {
  const { supabase } = await requirePlayer();
  const { data, error } = await supabase.rpc("open_day")
    .single<{ today: string; gesture: string; program_day: number }>();
  if (error) throw new Error(error.message);
  return data;
});

export const getFlames = cache(async () => {
  const { supabase } = await requirePlayer();
  const { data, error } = await supabase.rpc("get_flames").returns<Flames[]>();
  if (error) throw new Error(error.message);
  return new Map((data as Flames[]).map((f) => [f.user_id, f]));
});

/** Règle les raids finis ou restés sans réponse. */
export const refreshRaids = cache(async () => {
  const { supabase } = await requirePlayer();
  const { error } = await supabase.rpc("refresh_raids");
  if (error) console.error(error);
});

/** Clôt les versus finis avant de lire les scores et l'XP. */
export const refreshVersus = cache(async () => {
  const { supabase } = await requirePlayer();
  const { error } = await supabase.rpc("refresh_versus");
  if (error) console.error(error);
});

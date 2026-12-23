"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { safeNext } from "@/lib/game";

export type Result = { error?: string; ok?: string };

/** Les fonctions SQL lèvent leurs messages en français (P0001) ; le reste est technique. */
function explain(error: { code?: string; message: string }): Result {
  if (error.code === "P0001") return { error: error.message };
  if (error.code === "23514") return { error: "Une des valeurs saisies n'est pas acceptée. Vérifie le formulaire." };
  console.error(error);
  return { error: "L'action n'a pas abouti. Vérifie ta connexion et réessaie." };
}
const text = (form: FormData, key: string) => String(form.get(key) ?? "");

export async function completeOnboarding(_: Result, form: FormData): Promise<Result> {
  const supabase = await supabaseServer();
  const username = text(form, "username").trim();
  if (!/^[A-Za-zÀ-ÖØ-öø-ÿ0-9_ -]{2,20}$/.test(username))
    return { error: "Ton pseudo doit faire 2 à 20 caractères : lettres, chiffres, espace, - ou _." };
  const { error } = await supabase.rpc("complete_onboarding", {
    p_username: username, p_level: text(form, "level"), p_timezone: text(form, "timezone"),
    p_objective: text(form, "objective"), p_equipment: text(form, "equipment"),
    p_days: Number(form.get("days")), p_discomfort: text(form, "discomfort"),
  });
  if (error) return explain(error);
  revalidatePath("/", "layout");
  redirect(safeNext(form.get("next")));
}

export async function acceptInvite(_: Result, form: FormData): Promise<Result> {
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc("accept_invite", { p_code: text(form, "code") });
  if (error) return explain(error);
  revalidatePath("/", "layout");
  redirect("/allies");
}

export async function renewInvite(): Promise<Result> {
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc("renew_invite");
  if (error) return explain(error);
  revalidatePath("/allies");
  return { ok: "Nouveau lien créé. L'ancien ne marche plus." };
}

export async function removeFriend(id: string): Promise<Result> {
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc("remove_friend", { p_friend: id });
  if (error) return explain(error);
  revalidatePath("/", "layout");
  return {};
}

export async function createQuests(_: Result, form: FormData): Promise<Result> {
  const start = text(form, "date");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) return { error: "Choisis une date." };
  const days = form.getAll("weekday").map(Number);
  const weeks = Math.min(Math.max(Number(form.get("weeks")) || 1, 1), 4);
  const first = Date.parse(`${start}T00:00:00Z`);

  const dates = days.length
    ? Array.from({ length: weeks * 7 }, (_, i) => new Date(first + i * 864e5))
        .filter((d) => days.includes(d.getUTCDay())).map((d) => d.toISOString().slice(0, 10))
    : [start];

  const supabase = await supabaseServer();
  const { error } = await supabase.rpc("create_quests", {
    p_for: form.getAll("for").map(String), p_title: text(form, "title"),
    p_sets: Number(form.get("sets")), p_target: Number(form.get("target")),
    p_unit: text(form, "unit"), p_level: text(form, "level"), p_dates: dates,
  });
  if (error) return explain(error);
  revalidatePath("/", "layout");
  redirect("/");
}

export async function deleteQuest(id: string): Promise<Result> {
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc("delete_quest", { p_quest: id });
  if (error) return explain(error);
  revalidatePath("/");
  return {};
}

export async function submitProof(input: { quest: string; path: string; reported: number; reviewer: string }): Promise<Result> {
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc("submit_proof", {
    p_quest: input.quest, p_path: input.path, p_reported: input.reported, p_reviewer: input.reviewer,
  });
  if (error) return explain(error);
  revalidatePath("/", "layout");
  return {};
}

export async function reviewProof(id: string, accept: boolean, reaction: string | null): Promise<Result> {
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc("review_proof", { p_proof: id, p_accept: accept, p_reaction: reaction });
  if (error) return explain(error);
  revalidatePath("/", "layout");
  return {};
}

export async function proposeVersus(_: Result, form: FormData): Promise<Result> {
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc("propose_versus", {
    p_opponent: text(form, "opponent"), p_exercise: text(form, "exercise"), p_mode: text(form, "mode"),
    p_days: Number(form.get("days")), p_stake: text(form, "stake"),
  });
  if (error) return explain(error);
  revalidatePath("/", "layout");
  redirect("/arene");
}

export async function answerVersus(id: string, accept: boolean): Promise<Result> {
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc("answer_versus", { p_challenge: id, p_accept: accept });
  if (error) return explain(error);
  revalidatePath("/", "layout");
  return {};
}

export async function cancelVersus(id: string): Promise<Result> {
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc("cancel_versus", { p_challenge: id });
  if (error) return explain(error);
  revalidatePath("/arene");
  return {};
}

export async function submitVersusProof(input: { versus: string; path: string; reported: number }): Promise<Result> {
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc("submit_versus_proof", { p_challenge: input.versus, p_path: input.path, p_reported: input.reported });
  if (error) return explain(error);
  revalidatePath("/", "layout");
  return {};
}

export async function reviewVersusProof(id: string, accept: boolean, reaction: string | null): Promise<Result> {
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc("review_versus_proof", { p_proof: id, p_accept: accept, p_reaction: reaction });
  if (error) return explain(error);
  revalidatePath("/", "layout");
  return {};
}

export async function markBadgesSeen(): Promise<void> {
  const supabase = await supabaseServer();
  await supabase.rpc("mark_badges_seen");
  revalidatePath("/");
}

export async function signOut() {
  const supabase = await supabaseServer();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/connexion");
}

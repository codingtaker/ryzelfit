"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { supabaseServer } from "@/lib/supabase/server";
import { prepareWeek } from "@/lib/coach";
import { safeNext, type NotificationSettings, type Reward } from "@/lib/game";
import { getUserId } from "@/lib/player";
import { pushConfigured, sendNotifications, welcome } from "@/lib/push";
import { eraseFolder, eraseVideos, eraseWithdrawn, keepReported } from "@/lib/videos";

/** `retry` : panne technique, la même demande peut réussir plus tard. */
export type Result = { error?: string; ok?: string; retry?: boolean };

/** Les fonctions SQL lèvent leurs messages en français (P0001) ; le reste est technique. */
function explain(error: { code?: string; message: string }): Result {
  if (error.code === "P0001") return { error: error.message };
  if (error.code === "23514") return { error: "Une des valeurs saisies n'est pas acceptée. Vérifie le formulaire." };
  console.error(error);
  return { error: "L'action n'a pas abouti. Vérifie ta connexion et réessaie.", retry: true };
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
  const { data, error } = await supabase.rpc("accept_invite", { p_code: text(form, "code") }).single<{ host: string; allied: boolean }>();
  if (error) return explain(error);
  after(() => sendNotifications([data.host]));
  revalidatePath("/", "layout");
  redirect("/allies");
}

export async function answerRequest(id: string, accept: boolean): Promise<Result> {
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc("answer_request", { p_sender: id, p_accept: accept });
  if (error) return explain(error);
  if (accept) after(() => sendNotifications([id]));
  revalidatePath("/", "layout");
  return {};
}

export async function cancelRequest(id: string): Promise<Result> {
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc("cancel_request", { p_receiver: id });
  if (error) return explain(error);
  revalidatePath("/", "layout");
  return {};
}

export async function reportPlayer(target: { player: string } | { proof: string; versus: boolean }, reason: string, details: string): Promise<Result> {
  const supabase = await supabaseServer();
  const video = "proof" in target;
  const { data, error } = await supabase.rpc("report_player", {
    p_player: video ? null : target.player, p_proof: video ? target.proof : null, p_versus: video && target.versus,
    p_reason: reason, p_details: details,
  }).single<{ report: string; source: string | null }>();
  if (error) return explain(error);
  // Le signalement est déjà enregistré : une copie manquée ne doit pas faire croire à un échec.
  if (data.source) try { await keepReported(data.report, data.source); } catch (e) { console.error("Copie signalée", e); }
  return { ok: "Signalement envoyé. Merci, nous allons l'examiner." };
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
    p_exercise: text(form, "exercise") === "autre" ? null : text(form, "exercise"),
  });
  if (error) return explain(error);
  after(() => sendNotifications(form.getAll("for").map(String)));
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

export async function completeSolo(id: string): Promise<Result> {
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc("complete_solo", { p_quest: id });
  if (error) return explain(error);
  revalidatePath("/", "layout");
  return {};
}

export async function submitProof(input: { quest: string; path: string; reported: number; reviewers: string[]; challenge: boolean }): Promise<Result> {
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc("submit_group_proof", {
    p_quest: input.quest, p_path: input.path, p_reported: input.reported, p_reviewers: input.reviewers, p_challenge: input.challenge,
  });
  if (error) return explain(error);
  after(() => sendNotifications(input.reviewers));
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
  // Absent en mode brut : la base garde l'objectif du niveau, qui n'y sert pas.
  const goal = (key: string) => (form.has(key) ? Math.round(Number(form.get(key))) || 0 : null);
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc("propose_versus", {
    p_opponent: text(form, "opponent"), p_exercise: text(form, "exercise"), p_mode: text(form, "mode"),
    p_days: Number(form.get("days")), p_stake: text(form, "stake"),
    p_goal: goal("goal"), p_rival_goal: goal("rivalGoal"),
  });
  if (error) return explain(error);
  after(() => sendNotifications([text(form, "opponent")]));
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
  const { data: rivals } = await supabase.from("challenge_members").select("user_id")
    .eq("challenge_id", input.versus).neq("user_id", await getUserId());
  after(() => sendNotifications(rivals?.map((r) => r.user_id) ?? []));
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

export async function createRaid(_: Result, form: FormData): Promise<Result> {
  const allies = form.getAll("allies").map(String);
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc("create_raid", { p_allies: allies, p_boss: text(form, "boss"), p_days: Number(form.get("days")) });
  if (error) return explain(error);
  after(() => sendNotifications(allies));
  revalidatePath("/", "layout");
  redirect("/arene");
}

async function raidAction(name: "answer_raid" | "launch_raid" | "cancel_raid", args: Record<string, unknown>): Promise<Result> {
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc(name, args);
  if (error) return explain(error);
  revalidatePath("/", "layout");
  return {};
}
export const answerRaid = async (id: string, accept: boolean) => raidAction("answer_raid", { p_raid: id, p_accept: accept });
export const launchRaid = async (id: string) => raidAction("launch_raid", { p_raid: id });
export const cancelRaid = async (id: string) => raidAction("cancel_raid", { p_raid: id });

/** Accord du joueur, puis première préparation si la semaine le permet encore. */
export async function enableCoach(): Promise<Result> {
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc("set_coach", { p_on: true });
  if (error) return explain(error);
  return askCoach();
}

export async function disableCoach(): Promise<Result> {
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc("set_coach", { p_on: false });
  if (error) return explain(error);
  revalidatePath("/coach");
  return { ok: "Le coach IA est coupé. Plus rien ne lui est envoyé." };
}

export async function askCoach(): Promise<Result> {
  // L'identité vient de la session vérifiée, jamais du navigateur.
  const id = await getUserId();
  if (!id) redirect("/connexion");
  const outcome = await prepareWeek(id);
  revalidatePath("/", "layout");
  switch (outcome) {
    case "pret": return { ok: "Ta semaine est prête." };
    case "rien": return { ok: "Cette semaine est déjà en place. Le coach prépare la suivante." };
    case "secours": return { ok: "Le coach n'a pas rendu un programme valable. Tu gardes le programme de ton niveau cette semaine." };
    case "indisponible": return { error: "Le coach ne répond pas pour le moment. Tu gardes le programme de ton niveau et tu peux réessayer plus tard." };
  }
}

export async function rateWeek(program: string, feeling: string): Promise<Result> {
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc("rate_week", { p_program: program, p_feeling: feeling });
  if (error) return explain(error);
  revalidatePath("/coach");
  return {};
}

export async function reportPain(exercise: string): Promise<Result> {
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc("report_pain", { p_exercise: exercise });
  if (error) return explain(error);
  revalidatePath("/", "layout");
  redirect("/coach#douleurs");
}

export async function clearPain(exercise: string): Promise<Result> {
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc("clear_pain", { p_exercise: exercise });
  if (error) return explain(error);
  revalidatePath("/coach");
  return {};
}

export async function nudgeFriend(id: string): Promise<Result> {
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc("nudge_friend", { p_friend: id });
  if (error) return explain(error);
  after(() => sendNotifications([id]));
  revalidatePath("/allies");
  return { ok: "Coup de coude envoyé." };
}

export async function openChest(): Promise<Result & { reward?: Reward }> {
  const supabase = await supabaseServer();
  const { data: id, error } = await supabase.rpc("open_chest");
  if (error) return explain(error);
  const { data: reward } = id ? await supabase.from("rewards").select("id, kind, name").eq("id", id).single<Reward>() : { data: null };
  revalidatePath("/", "layout");
  return reward ? { reward } : {};
}

export async function wearRewards(title: string | null, frame: string | null): Promise<Result> {
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc("wear_rewards", { p_title: title, p_frame: frame });
  if (error) return explain(error);
  revalidatePath("/", "layout");
  return { ok: "C'est en place. Tes alliés le voient aussi." };
}

export async function setAvatar(avatar: string): Promise<Result> {
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc("set_avatar", { p_avatar: avatar });
  if (error) return explain(error);
  revalidatePath("/", "layout");
  return {};
}

export async function markBadgesSeen(): Promise<void> {
  const supabase = await supabaseServer();
  await supabase.rpc("mark_badges_seen");
  revalidatePath("/");
}

export async function markSeasonsSeen(): Promise<void> {
  const supabase = await supabaseServer();
  await supabase.rpc("mark_seasons_seen");
  revalidatePath("/");
}

export async function savePush(input: { endpoint: string; p256dh: string; auth: string }): Promise<Result> {
  const id = await getUserId();
  if (!id) redirect("/connexion");
  if (!pushConfigured()) return { error: "Les notifications ne sont pas encore disponibles." };
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc("save_push", { p_endpoint: input.endpoint, p_p256dh: input.p256dh, p_auth: input.auth });
  if (error?.code === "23514") return { error: "Ce navigateur utilise un service de notifications que RYZELFit ne connaît pas." };
  if (error) return explain(error);
  const reached = await welcome(id, input.endpoint);
  revalidatePath("/", "layout");
  return reached ? { ok: "C'est activé. Une notification d'essai vient de partir." }
    : { error: "Ton appareil est enregistré, mais l'essai n'est pas parti. Coupe puis réactive les notifications." };
}

export async function removePush(endpoint: string): Promise<Result> {
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc("remove_push", { p_endpoint: endpoint });
  if (error) return explain(error);
  revalidatePath("/", "layout");
  return {};
}

export async function saveNotificationSettings(s: NotificationSettings): Promise<Result> {
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc("save_notification_settings", {
    p_quests: s.quests, p_proofs: s.proofs, p_flame: s.flame, p_versus: s.versus, p_quiet_start: s.quiet_start, p_quiet_end: s.quiet_end, p_nudges: s.nudges,
  });
  if (error) return explain(error);
  revalidatePath("/notifications");
  return { ok: "Réglages enregistrés." };
}

export async function blockPlayer(id: string): Promise<Result> {
  const me = await getUserId();
  if (!me) redirect("/connexion");
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc("block_player", { p_player: id });
  if (error) return explain(error);
  // Le blocage est acquis et les vidéos déjà invisibles : un échec ici attend la tâche de nuit.
  await eraseWithdrawn(me).catch(console.error);
  revalidatePath("/", "layout");
  return {};
}

/** Une action du défi : un seul appel, puis tout se relit. */
async function eventCall(name: string, args: Record<string, unknown>): Promise<Result> {
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc(name, args);
  if (error) return explain(error);
  revalidatePath("/", "layout");
  return {};
}
export async function joinEvent(id: string): Promise<Result> { return eventCall("join_event", { p_event: id }); }
export async function leaveEvent(id: string): Promise<Result> { return eventCall("leave_event", { p_event: id }); }
export async function startEventStep(id: string, step: number): Promise<Result> { return eventCall("start_event_step", { p_event: id, p_step: step }); }
export async function blockRival(id: string): Promise<Result> { return eventCall("block_rival", { p_player: id }); }

export async function unblockPlayer(id: string): Promise<Result> {
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc("unblock_player", { p_player: id });
  if (error) return explain(error);
  revalidatePath("/confidentialite");
  return {};
}

export async function withdrawProof(id: string, versus: boolean): Promise<Result> {
  const supabase = await supabaseServer();
  // La base vérifie que la preuve est bien au joueur avant de donner le chemin.
  const { data: path, error } = await supabase.rpc("withdraw_proof", { p_proof: id, p_versus: versus });
  if (error) return explain(error);
  try {
    await eraseVideos(supabaseAdmin(), versus ? "challenge_proofs" : "proofs", [{ id, path: path as string }]);
  } catch (e) {
    console.error(e);
    return { error: "La vidéo n'a pas pu être effacée tout de suite. Réessaie, sinon elle partira automatiquement." };
  }
  revalidatePath("/", "layout");
  return {};
}

export async function deleteAccount(_: Result, form: FormData): Promise<Result> {
  // L'identité vient de la session vérifiée, jamais du formulaire.
  const id = await getUserId();
  if (!id) redirect("/connexion");
  const supabase = await supabaseServer();
  const { data: me, error } = await supabase.from("profiles").select("username").eq("id", id).single();
  if (error) return explain(error);
  if (text(form, "username").trim().toLowerCase() !== me.username?.toLowerCase()) return { error: "Ce n'est pas ton pseudo. Vérifie l'orthographe." };
  // Un versus arrivé à terme donne son résultat à l'adversaire avant le départ.
  await supabase.rpc("refresh_versus");
  try {
    // Supabase refuse d'effacer un compte qui possède encore des fichiers.
    await eraseFolder(id);
    const { error: e2 } = await supabaseAdmin().auth.admin.deleteUser(id);
    if (e2) throw e2;
  } catch (e) {
    console.error(e);
    return { error: "Ton compte n'est pas encore effacé. Réessaie dans un instant." };
  }
  await supabase.auth.signOut({ scope: "local" });
  revalidatePath("/", "layout");
  redirect("/connexion?compte=efface");
}

export async function confirmEmail(form: FormData): Promise<void> {
  const supabase = await supabaseServer();
  const recovery = form.get("type") === "recovery";
  const { error } = await supabase.auth.verifyOtp({ type: recovery ? "recovery" : "email", token_hash: text(form, "token_hash") });
  if (error) {
    console.warn("Confirmation refusée :", error.code ?? error.name);
    // Lien ouvert deux fois : la première a déjà connecté la personne.
    const { data } = await supabase.auth.getClaims();
    if (data?.claims) redirect(safeNext(form.get("next")));
    redirect(`/connexion?erreur=${recovery ? "lien" : "confirmation"}&next=${encodeURIComponent(safeNext(form.get("next")))}`);
  }
  revalidatePath("/", "layout");
  redirect(recovery ? "/mot-de-passe" : safeNext(form.get("next")));
}

export async function signOut() {
  const supabase = await supabaseServer();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/connexion");
}

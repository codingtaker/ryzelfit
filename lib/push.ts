import "server-only";
import { sendNotification, WebPushError } from "web-push";
import { seasonName } from "@/lib/game";
import { SITE } from "@/lib/site";
import { supabaseAdmin as admin } from "@/lib/supabase/admin";

const HOUR = 3600;

type Claim = { message: string; player: string } & (
  | { topic: "quetes"; details: { nombre: number; jours: number } }
  | { topic: "rappel"; details: { jours: number; soir: boolean; allies: string[] } }
  | { topic: "absence"; details: { jours: number; allies: string[] } }
  | { topic: "preuve"; details: { de: string[]; nombre: number; versus: boolean } }
  | { topic: "defi"; details: { de: string[]; nombre: number; raid?: boolean } }
  | { topic: "ami"; details: { de: string[]; accepte: boolean } }
  | { topic: "surprise"; details: { titre: string; xp: number; minutes: number } }
  | { topic: "coup"; details: { de: string[] } }
  | { topic: "quete_ami"; details: { de: string[]; nombre: number; titre: string; aujourdhui: boolean } }
  | { topic: "boss"; details: { boss: string; reste: number } }
  | { topic: "saison"; details: { mois: string; place: number | null; joueurs: number; regulier: boolean } }
  | { topic: "flamme"; details: { jours: number; joker: boolean; heures: number; moment: "soir" | "fin" | "eteinte" | "joker" } }
);
type Device = { id: string; user_id: string; endpoint: string; p256dh: string; auth: string };
type Push = { title: string; body: string; url: string; tag: string };

export const pushKey = () => process.env.VAPID_PUBLIC_KEY || null;
export const pushConfigured = () => !!pushKey() && !!process.env.VAPID_PRIVATE_KEY && !!process.env.SUPABASE_SECRET_KEY;

const names = (list: string[]) =>
  list.length === 1 ? list[0] : list.length === 2 ? `${list[0]} et ${list[1]}` : `${list[0]} et ${list.length - 1} autres alliés`;

const inRow = (n: number) => (n > 1 ? `${n} jours de suite` : "un jour");
/** Une tournure parmi plusieurs, pour ne pas envoyer chaque jour la même phrase. */
const pick = <T,>(message: string, list: T[]) => list[parseInt(message.slice(0, 6), 16) % list.length];

/** Le texte et la durée de vie : un rappel du matin n'a plus de sens le soir. */
function write(claim: Claim): { push: Push; ttl: number } {
  switch (claim.topic) {
    case "quetes": {
      const { nombre: n, jours } = claim.details;
      return { ttl: 6 * HOUR, push: { title: n > 1 ? `Tes ${n} quêtes du jour sont prêtes` : "Ta quête du jour est prête",
        body: jours > 0 ? `Flamme : ${inRow(jours)}. Ajoute le suivant.` : pick(claim.message, ["Choisis-en une et lance-toi.", "Commence par la plus courte.", "Une seule suffit pour allumer ta flamme."]),
        url: "/", tag: "quetes" } };
    }
    case "rappel": {
      const { jours, soir, allies } = claim.details;
      if (allies.length) return { ttl: 3 * HOUR, push: { title: `${names(allies)} ${allies.length > 1 ? "ont" : "a"} déjà joué aujourd'hui`,
        body: pick(claim.message, ["Et toi ? Une quête et tu es à égalité.", "Ne leur laisse pas toute l'XP.", "À ton tour de te filmer."].map((t) => allies.length > 1 ? t : t.replace("leur laisse", "lui laisse"))), url: "/", tag: "rappel" } };
      if (soir) return { ttl: 3 * HOUR, push: { ...pick(claim.message, [
        { title: "Allume une flamme ce soir", body: "Une seule quête, même courte, et c'est parti." },
        { title: "Il reste une place pour toi ce soir", body: "Quelques minutes suffisent pour une quête." },
        { title: "Avant de te poser…", body: "Une petite quête, et ta journée compte." },
      ]), url: "/", tag: "rappel" } };
      return { ttl: 3 * HOUR, push: { ...pick(claim.message, [
        { title: "C'est l'heure de ta quête", body: jours > 0 ? `${inRow(jours).replace(/^u/, "U")} déjà. On continue ?` : "Quelques minutes, et c'est fait." },
        { title: "Tes quêtes t'attendent toujours", body: "Prends la plus courte et lance-toi." },
        { title: "Petite pause sport ?", body: jours > 0 ? "Fais-la maintenant, ta flamme sera tranquille ce soir." : "Une seule série, c'est déjà un début." },
      ]), url: "/", tag: "rappel" } };
    }
    case "absence": {
      const { jours, allies } = claim.details;
      if (jours >= 30) return { ttl: 24 * HOUR, push: { title: "On arrête de te relancer", body: "Ces rappels ne semblent pas t'aider. Ta place reste ici, reviens quand tu veux.", url: "/", tag: "rappel" } };
      return { ttl: 24 * HOUR, push: allies.length
        ? { title: `${names(allies)} ${allies.length > 1 ? "s'entraînent" : "s'entraîne"} sans toi`, body: `${jours} jours sans quête. Reviens avec une toute petite.`, url: "/", tag: "rappel" }
        : { ...pick(claim.message, [
          { title: `${jours} jours sans te voir`, body: "On reprend en douceur ? Une seule série suffit." },
          { title: "Ta flamme t'attend", body: "Une quête, et elle repart." },
          { title: "Le plus dur, c'est de rouvrir l'appli", body: "Le reste tient en une série." },
        ]), url: "/", tag: "rappel" } };
    }
    case "preuve": {
      const { de, nombre: n, versus } = claim.details;
      return { ttl: 12 * HOUR, push: {
        title: n > 1 ? `${n} preuves à valider` : `${de[0]} attend ton verdict`,
        body: n > 1 ? `${names(de)} ${de.length > 1 ? "attendent" : "attend"} ton verdict.` : "Regarde sa vidéo et valide-la. Tu as 24 heures.",
        url: versus ? "/arene" : "/allies", tag: "preuve" } };
    }
    case "defi": {
      const { de, nombre: n, raid } = claim.details;
      return { ttl: 24 * HOUR, push: {
        title: n > 1 ? `${n} défis t'attendent` : `${de[0]} ${raid ? "t'appelle en raid" : "te défie"}`, body: n > 1 ? `De ${names(de)}. Réponds dans l'Arène.` : "Tu as 48 heures pour répondre.",
        url: "/arene", tag: "defi" } };
    }
    case "ami": {
      const { de, accepte } = claim.details;
      const who = de.length > 2 ? `${de[0]} et ${de.length - 1} autres joueurs` : names(de);
      return { ttl: 24 * HOUR, push: accepte
        ? { title: de.length > 1 ? `${who} sont tes nouveaux alliés` : `${who} a accepté de s'entraîner avec toi`, body: "Vous êtes alliés. Envoie une première quête.", url: "/allies", tag: "ami" }
        : { title: `${who} ${de.length > 1 ? "veulent" : "veut"} devenir ton allié`, body: "Accepte ou refuse la demande.", url: "/allies", tag: "ami" } };
    }
    case "surprise": {
      const { titre, xp, minutes } = claim.details;
      return { ttl: minutes * 60, push: { title: "Quête surprise !", body: `${titre}, une seule série, ${xp} XP. Elle se referme dans ${minutes >= 105 ? "deux heures" : `${minutes} minutes`}.`, url: "/", tag: "surprise" } };
    }
    case "coup": {
      const { de } = claim.details;
      return { ttl: 6 * HOUR, push: { title: `${names(de)} ${de.length > 1 ? "te donnent" : "te donne"} un coup de coude`, body: "Une seule quête suffit pour répondre.", url: "/", tag: "coup" } };
    }
    case "quete_ami": {
      const { de, nombre: n, titre, aujourdhui } = claim.details;
      return { ttl: 24 * HOUR, push: {
        title: n > 1 ? `${n} nouvelles quêtes de tes alliés` : `${de[0]} t'envoie une quête`,
        body: n > 1 ? `De ${names(de)}. À toi de jouer.` : `${titre}. ${aujourdhui ? "C'est pour aujourd'hui." : "Elle t'attend dans tes quêtes à venir."}`,
        url: "/", tag: "quete-ami" } };
    }
    case "boss": {
      const { boss, reste } = claim.details;
      return { ttl: 12 * HOUR, push: { title: "Le boss est presque vaincu", body: `${boss} : plus que ${reste} % de ses forces. Une quête peut l'achever.`, url: "/arene", tag: "boss" } };
    }
    case "saison": {
      const { mois, place, joueurs, regulier } = claim.details;
      const rank = place && `Tu finis ${place === 1 ? "1er" : `${place}e`} sur ${joueurs}`;
      return { ttl: 24 * HOUR, push: { title: `Saison ${seasonName(mois)} terminée`,
        body: `${rank ? `${rank}${regulier ? ", avec le badge de régularité" : ""}.` : "Tu gagnes le badge de régularité."} Une nouvelle saison commence.`,
        url: "/", tag: "saison" } };
    }
    case "flamme": {
      const { jours, joker, heures, moment } = claim.details;
      if (moment === "eteinte") return { ttl: 6 * HOUR, push: { title: "Ta flamme s'est éteinte", body: `Elle a tenu ${jours} jours. Une quête aujourd'hui et tu en rallumes une.`, url: "/", tag: "flamme" } };
      if (moment === "joker") return { ttl: 6 * HOUR, push: { title: "Un joker a sauvé ta flamme", body: `${jours} jours toujours en jeu. ${joker ? "Il t'en reste un." : "C'était le dernier : joue aujourd'hui."}`, url: "/", tag: "flamme" } };
      if (moment === "fin") return { ttl: HOUR, push: { title: `Plus que ${heures} heures pour ta flamme`,
        body: `${jours > 1 ? `${jours} jours de suite` : "Ton premier jour"}${joker ? " : ton joker y passera." : " partiront à minuit.".replace("partiront", jours > 1 ? "partiront" : "partira")} Une seule série suffit.`, url: "/", tag: "flamme" } };
      return { ttl: 3 * HOUR, push: { title: "Ta flamme faiblit",
        body: `${jours > 1 ? `${jours} jours de suite` : "Un jour"} en jeu. ${joker ? "Une quête ce soir et tu gardes ton joker." : "Une seule quête ce soir suffit à la garder."}`,
        url: "/", tag: "flamme" } };
    }
  }
}

/** Renvoie le nombre d'appareils joints. Un abonnement disparu est effacé. */
async function deliver(db: ReturnType<typeof admin>, devices: Device[], push: Push, ttl: number) {
  const sent = await Promise.all(devices.map(async (d) => {
    try {
      await sendNotification({ endpoint: d.endpoint, keys: { p256dh: d.p256dh, auth: d.auth } }, JSON.stringify(push), {
        vapidDetails: { subject: SITE, publicKey: process.env.VAPID_PUBLIC_KEY!, privateKey: process.env.VAPID_PRIVATE_KEY! },
        // Urgent : sinon Android garde le message pour lui tant que le téléphone dort.
        TTL: ttl, timeout: 10_000, urgency: "high",
      });
      return true;
    } catch (e) {
      const status = e instanceof WebPushError ? e.statusCode : 0;
      if (status === 404 || status === 410) await db.from("push_subscriptions").delete().eq("id", d.id);
      else console.error("Notification non envoyée", status || (e instanceof Error ? e.message : e));
      return false;
    }
  }));
  return sent.filter(Boolean).length;
}

/** Envoie ce que la base juge utile, à ces joueurs ou à tous. Ne lève jamais : le jeu passe avant. */
export async function sendNotifications(users?: string[]): Promise<{ sent: number; failed: number }> {
  const total = { sent: 0, failed: 0 };
  if (!pushConfigured() || users?.length === 0) return total;
  try {
    const db = admin();
    const { data, error } = await db.rpc("claim_notifications", { p_users: users ?? null });
    if (error) throw new Error(error.message);
    const claims = data as Claim[];
    if (!claims.length) return total;
    const { data: devices, error: e2 } = await db.from("push_subscriptions").select("id, user_id, endpoint, p256dh, auth")
      .in("user_id", claims.map((c) => c.player)).returns<Device[]>();
    await Promise.all(claims.map(async (claim) => {
      const { push, ttl } = write(claim);
      const reached = e2 ? 0 : await deliver(db, devices.filter((d) => d.user_id === claim.player), push, ttl);
      if (reached) { total.sent++; return; }
      total.failed++;
      // Personne ne l'a reçu : le prochain passage réessaiera si le sujet est encore d'actualité.
      await db.from("notifications").delete().eq("message_id", claim.message);
    }));
    if (e2) throw new Error(e2.message);
  } catch (e) {
    console.error("Notifications", e instanceof Error ? e.message : e);
  }
  return total;
}

/** Confirme sur l'appareil qui vient de s'abonner. Sert aussi d'essai. */
export async function welcome(user: string, endpoint: string): Promise<boolean> {
  const db = admin();
  const { data } = await db.from("push_subscriptions").select("id, user_id, endpoint, p256dh, auth")
    .eq("user_id", user).eq("endpoint", endpoint).returns<Device[]>();
  return !!data?.length && (await deliver(db, data, {
    title: "Notifications activées", body: "Tu sauras quand un allié t'attend.", url: "/notifications", tag: "essai",
  }, HOUR)) > 0;
}

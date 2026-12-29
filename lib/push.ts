import "server-only";
import { sendNotification, WebPushError } from "web-push";
import { seasonName } from "@/lib/game";
import { SITE } from "@/lib/site";
import { supabaseAdmin as admin } from "@/lib/supabase/admin";

const HOUR = 3600;

type Claim = { message: string; player: string } & (
  | { topic: "quetes"; details: { nombre: number } }
  | { topic: "preuve"; details: { de: string[]; nombre: number; versus: boolean } }
  | { topic: "defi"; details: { de: string[]; nombre: number; raid?: boolean } }
  | { topic: "ami"; details: { de: string[]; accepte: boolean } }
  | { topic: "surprise"; details: { titre: string; xp: number; minutes: number } }
  | { topic: "coup"; details: { de: string[] } }
  | { topic: "quete_ami"; details: { de: string[]; nombre: number; titre: string; aujourdhui: boolean } }
  | { topic: "boss"; details: { boss: string; reste: number } }
  | { topic: "saison"; details: { mois: string; place: number | null; joueurs: number; regulier: boolean } }
  | { topic: "flamme"; details: { jours: number; joker: boolean } }
);
type Device = { id: string; user_id: string; endpoint: string; p256dh: string; auth: string };
type Push = { title: string; body: string; url: string; tag: string };

export const pushKey = () => process.env.VAPID_PUBLIC_KEY || null;
export const pushConfigured = () => !!pushKey() && !!process.env.VAPID_PRIVATE_KEY && !!process.env.SUPABASE_SECRET_KEY;

const names = (list: string[]) =>
  list.length === 1 ? list[0] : list.length === 2 ? `${list[0]} et ${list[1]}` : `${list[0]} et ${list.length - 1} autres alliés`;

/** Le texte et la durée de vie : un rappel du matin n'a plus de sens le soir. */
function write(claim: Claim): { push: Push; ttl: number } {
  switch (claim.topic) {
    case "quetes": {
      const n = claim.details.nombre;
      return { ttl: 6 * HOUR, push: { title: n > 1 ? `Tes ${n} quêtes du jour sont prêtes` : "Ta quête du jour est prête", body: "Choisis-en une et filme-toi.", url: "/", tag: "quetes" } };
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
      const { jours, joker } = claim.details;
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
        TTL: ttl, timeout: 10_000,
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

"use client";

import { useEffect, useState, useTransition } from "react";
import { removePush, saveNotificationSettings, savePush, signOut, type Result } from "@/app/actions";
import type { NotificationSettings } from "@/lib/game";
import { forgetDevice, pendingVideos } from "@/lib/outbox";
import { AppleSteps, isApple } from "./install";
import { Message } from "./ui";

type State = "lecture" | "absent" | "iphone" | "bloque" | "inactif" | "actif";

const bytes = (key: string) => Uint8Array.from(atob(key.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const current = async () => (await navigator.serviceWorker?.getRegistration("/"))?.pushManager?.getSubscription() ?? null;

async function detach() {
  const sub = await current();
  if (!sub) return;
  await removePush(sub.endpoint);
  await sub.unsubscribe();
}

export function PushSwitch({ publicKey, endpoints }: { publicKey: string; endpoints: string[] }) {
  const [state, setState] = useState<State>("lecture");
  const [result, setResult] = useState<Result>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      if (!("serviceWorker" in navigator && "PushManager" in window && "Notification" in window)) {
        // Sur iPhone et iPad, les notifications n'existent que dans l'application installée.
        return setState(isApple() ? "iphone" : "absent");
      }
      if (Notification.permission === "denied") return setState("bloque");
      const sub = await current();
      setState(sub && endpoints.includes(sub.endpoint) ? "actif" : "inactif");
    })().catch(() => setState("absent"));
  }, [endpoints]);

  async function enable() {
    setBusy(true);
    setResult({});
    try {
      const permission = await Notification.requestPermission();
      if (permission === "denied") return setState("bloque");
      if (permission !== "granted") return setResult({ error: "Il faut accepter la demande du téléphone pour recevoir les notifications." });
      await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
      const registration = await navigator.serviceWorker.ready;
      // Un ancien abonnement peut dater d'une autre clé : on repart à neuf.
      await (await registration.pushManager.getSubscription())?.unsubscribe();
      const sub = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(publicKey) });
      const { keys } = sub.toJSON();
      const saved = await savePush({ endpoint: sub.endpoint, p256dh: keys!.p256dh, auth: keys!.auth });
      if (saved.error) await sub.unsubscribe();
      else setState("actif");
      setResult(saved);
    } catch (e) {
      console.error(e);
      setResult({ error: "L'activation n'a pas abouti. Vérifie ton réseau et réessaie." });
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setBusy(true);
    try {
      await detach();
      setState("inactif");
      setResult({ ok: "Ce téléphone ne recevra plus rien." });
    } catch {
      setResult({ error: "La coupure n'a pas abouti. Réessaie." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-4 grid gap-3">
      {state === "lecture" && <p className="text-cendre">Vérification de cet appareil…</p>}
      {state === "absent" && <p>Ce navigateur ne reçoit pas les notifications. Ouvre RYZELFit dans Chrome, Edge, Firefox ou Safari à jour.</p>}
      {state === "iphone" && <div className="border-l-4 border-laiton pl-4">
        <h2 className="text-2xl">Installe d'abord RYZELFit</h2>
        <p className="mt-1">Sur iPhone et iPad, il faut iOS 16.4 ou plus récent et l'application sur l'écran d'accueil.</p>
        <AppleSteps />
        <p className="mt-2">Reviens ensuite sur cette page, dans l'application.</p>
      </div>}
      {state === "bloque" && <p className="border-l-4 border-sang pl-4">Les notifications de RYZELFit sont bloquées. Autorise-les dans les réglages du site ou du téléphone, puis recharge cette page.</p>}
      {state === "actif" && <p className="text-xl text-mousse">Actives sur cet appareil.</p>}
      <Message result={result} />
      {state === "inactif" && <button className="btn btn-braise" disabled={busy} onClick={enable}>{busy ? "Un instant…" : "Activer sur cet appareil"}</button>}
      {state === "actif" && <button className="lien justify-self-start" disabled={busy} onClick={disable}>Couper sur cet appareil</button>}
    </div>
  );
}

const TOPICS: [keyof NotificationSettings, string, string][] = [
  ["quests", "Quêtes prêtes", "Le matin, et la quête surprise de la semaine"],
  ["proofs", "Preuves à valider", "Quand un allié attend ton verdict"],
  ["flame", "Flamme en danger", "Dès 19 h, si tu n'as rien fait"],
  ["versus", "Défis et demandes d'ami", "Un versus, un appel en raid, une demande reçue ou acceptée"],
  ["nudges", "Coups de coude", "Quand un allié te relance"],
];
const hours = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

export function PushSettings({ settings }: { settings: NotificationSettings }) {
  const [value, setValue] = useState(settings);
  const [result, setResult] = useState<Result>({});
  const [pending, start] = useTransition();
  const change = (part: Partial<NotificationSettings>) => { setValue({ ...value, ...part }); setResult({}); };
  return (
    <form className="mt-8 grid gap-6" onSubmit={(e) => { e.preventDefault(); start(async () => setResult(await saveNotificationSettings(value))); }}>
      <fieldset>
        <legend className="font-titre text-2xl font-bold">Me prévenir pour</legend>
        <div className="mt-2 divide-y divide-joint">
          {TOPICS.map(([key, label, hint]) => (
            <label key={key} className="flex min-h-12 items-center justify-between gap-4 py-3">
              <span><b>{label}</b><br /><span className="text-cendre">{hint}</span></span>
              <input type="checkbox" className="h-6 w-6 shrink-0 accent-laiton" checked={value[key] as boolean} onChange={(e) => change({ [key]: e.target.checked })} />
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="font-titre text-2xl font-bold">Heures calmes</legend>
        <p className="mt-1 text-cendre">Rien ne sonne pendant ce temps. Les messages encore utiles arrivent ensuite.</p>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <label className="grid gap-1">De
            <select className="champ" value={value.quiet_start} onChange={(e) => change({ quiet_start: Number(e.target.value) })}>
              {hours(20, 23).map((h) => <option key={h} value={h}>{h} h</option>)}
            </select>
          </label>
          <label className="grid gap-1">À
            <select className="champ" value={value.quiet_end} onChange={(e) => change({ quiet_end: Number(e.target.value) })}>
              {hours(5, 10).map((h) => <option key={h} value={h}>{h} h</option>)}
            </select>
          </label>
        </div>
      </fieldset>
      <Message result={result} />
      <button className="btn btn-pierre" disabled={pending}>{pending ? "Un instant…" : "Enregistrer mes réglages"}</button>
    </form>
  );
}

/** Détache d'abord ce téléphone : le compte suivant ne doit pas recevoir les messages du précédent. */
export function SignOut() {
  const [pending, start] = useTransition();
  return <button className="btn btn-pierre" disabled={pending} onClick={() => start(async () => {
    if (await pendingVideos() && !confirm("Une vidéo n'est pas encore partie. Si tu te déconnectes, elle sera perdue.")) return;
    await forgetDevice();
    await detach().catch(console.error);
    await signOut();
  })}>{pending ? "Un instant…" : "Se déconnecter"}</button>;
}

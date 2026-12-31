"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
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

const supported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

/** Pose la question du téléphone, puis lie cet appareil au compte. À appeler depuis un appui : Safari et Firefox l'exigent. */
async function activate(publicKey: string): Promise<{ state: "actif" | "bloque" | "inactif"; result: Result }> {
  try {
    const permission = await Notification.requestPermission();
    if (permission === "denied") return { state: "bloque", result: {} };
    if (permission !== "granted") return { state: "inactif", result: { error: "Il faut accepter la demande du téléphone pour recevoir les notifications." } };
    await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
    const registration = await navigator.serviceWorker.ready;
    // Un ancien abonnement peut dater d'une autre clé : on repart à neuf.
    await (await registration.pushManager.getSubscription())?.unsubscribe();
    const sub = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(publicKey) });
    const { keys } = sub.toJSON();
    const result = await savePush({ endpoint: sub.endpoint, p256dh: keys!.p256dh, auth: keys!.auth });
    if (result.error) await sub.unsubscribe();
    return { state: result.error ? "inactif" : "actif", result };
  } catch (e) {
    console.error(e);
    return { state: "inactif", result: { error: "L'activation n'a pas abouti. Vérifie ton réseau et réessaie." } };
  }
}

// Combien de fois ce joueur a dit « plus tard » sur ce téléphone, et quand.
const ASKED = "ryzelfit:notifications:";
const TIMES = 3, PAUSE = 3 * 864e5;
function mayAsk(userId: string) {
  try {
    const { n, at } = JSON.parse(localStorage.getItem(ASKED + userId) ?? '{"n":0,"at":0}');
    return n < TIMES && Date.now() - at > PAUSE;
  } catch { return false; /* stockage refusé : sans mémoire, la question reviendrait à chaque page */ }
}
function postpone(userId: string, forGood = false) {
  try {
    const { n } = JSON.parse(localStorage.getItem(ASKED + userId) ?? '{"n":0}');
    localStorage.setItem(ASKED + userId, JSON.stringify({ n: forGood ? TIMES : n + 1, at: Date.now() }));
  } catch { /* stockage refusé */ }
}

/** À la première entrée dans le jeu : dit à quoi servent les notifications, puis laisse le téléphone demander l'accord. */
export function PushInvite({ userId, publicKey, endpoints }: { userId: string; publicKey: string; endpoints: string[] }) {
  const path = usePathname();
  const dialog = useRef<HTMLDialogElement>(null);
  const [step, setStep] = useState<"question" | "actif" | "bloque">("question");
  const [result, setResult] = useState<Result>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    // Sur iPhone, rien ici tant que l'application n'est pas installée : l'accueil l'explique déjà.
    if (path === "/notifications" || !supported() || Notification.permission === "denied" || !mayAsk(userId)) return;
    let left = false;
    current().then((sub) => {
      if (!left && !(sub && endpoints.includes(sub.endpoint)) && !dialog.current?.open) dialog.current?.showModal();
    }).catch(console.error);
    return () => { left = true; };
  }, [path, userId, endpoints]);

  async function enable() {
    setBusy(true);
    setResult({});
    const next = await activate(publicKey);
    setStep(next.state === "inactif" ? "question" : next.state);
    setResult(next.result);
    setBusy(false);
  }

  return (
    <dialog ref={dialog} aria-labelledby="prevenir" onClose={() => { if (step === "question") postpone(userId); }}
      className="mx-auto mb-0 mt-auto w-full max-w-lg border-t-4 border-laiton bg-dalle px-5 pb-8 pt-6 text-os backdrop:bg-black/70">
      <div className="grid gap-4">
        {step === "question" && <>
          <h2 id="prevenir" className="text-3xl">On te prévient ?</h2>
          <p>Ton téléphone te fait signe quand :</p>
          <ul className="list-disc pl-5">
            <li>un allié t'envoie une quête ou te défie</li>
            <li>ta flamme est sur le point de s'éteindre</li>
            <li>le boss de ton raid est presque vaincu</li>
            <li>une vidéo attend ton verdict</li>
          </ul>
          <p className="text-cendre">Jusqu'à cinq messages par jour, jamais la nuit, et plus aucun rappel une fois ta quête faite.</p>
          <Message result={result} />
          <button className="btn btn-braise" disabled={busy} onClick={enable}>{busy ? "Un instant…" : "Activer les notifications"}</button>
          <button className="lien justify-self-center text-cendre" disabled={busy} onClick={() => dialog.current?.close()}>Plus tard</button>
        </>}
        {step === "actif" && <>
          <h2 id="prevenir" className="text-3xl">C'est activé</h2>
          <p>Une notification d'essai vient de partir. Tu peux choisir les sujets et les heures calmes dans ton profil.</p>
          <button className="btn btn-braise" onClick={() => dialog.current?.close()}>Continuer</button>
        </>}
        {step === "bloque" && <>
          <h2 id="prevenir" className="text-3xl">Notifications refusées</h2>
          <p>Si tu changes d'avis, autorise RYZELFit dans les réglages de ton téléphone, puis ouvre Notifications dans ton profil.</p>
          <button className="btn btn-pierre" onClick={() => dialog.current?.close()}>Continuer</button>
        </>}
      </div>
    </dialog>
  );
}

export function PushSwitch({ userId, publicKey, endpoints }: { userId: string; publicKey: string; endpoints: string[] }) {
  const [state, setState] = useState<State>("lecture");
  const [result, setResult] = useState<Result>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      if (!supported()) {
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
    const next = await activate(publicKey);
    setState(next.state);
    setResult(next.result);
    setBusy(false);
  }

  async function disable() {
    setBusy(true);
    try {
      await detach();
      // Coupées exprès : l'application ne les repropose plus d'elle-même.
      postpone(userId, true);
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
  ["quests", "Tes quêtes", "Le matin, puis un rappel à ton heure habituelle, et la quête surprise"],
  ["proofs", "Preuves à valider", "Quand un allié attend ton verdict"],
  ["flame", "Flamme en danger", "À 19 h et une dernière fois avant la nuit, si tu n'as rien fait"],
  ["versus", "Alliés et raids", "Une quête reçue, un défi, un boss presque vaincu, une demande d'ami, la fin d'une saison"],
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

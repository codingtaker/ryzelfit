"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Outbox } from "@/components/outbox";
import { CoachOverlay, coachWanted, testSound, wantCoach, type Count } from "@/components/coach-overlay";
import { Message } from "@/components/ui";
import { UNITS, type Unit } from "@/lib/game";
import type { Move } from "@/lib/pose";
import { deliver, dropParcel, flushParcels, getParcel, keepParcel, type Parcel } from "@/lib/outbox";

// Temps filmé : les pauses entre les séries ne comptent pas.
const MAX_SECONDS = 120;
// Certains téléphones ignorent le débit demandé : on s'arrête avant la limite du serveur (15 Mo).
const MAX_BYTES = 13 * 1024 * 1024;
const COUNTDOWN = 5;
const GROUP = "ryzelfit:juges";
const FORMATS = ["video/mp4;codecs=avc1.42E01E", "video/mp4", "video/webm;codecs=vp8", "video/webm"];

type Props = {
  userId: string; targetId: string; title: string; goal: string; unit: Unit; gesture: string;
  /** Sans réseau : la vidéo est seulement gardée, et on revient à la page hors ligne. */
  offline?: boolean; onLeave?: () => void;
  /** Geste que le coach visuel sait lire. Absent : il n'est pas proposé. */
  move?: Move | null;
} & (
  | { kind: "quete"; total: number; friends: { id: string; name: string }[] }
  // En versus, l'adversaire juge et le total n'est pas prérempli : chacun annonce ce qu'il a fait.
  | { kind: "versus" }
);
type Phase = "camera" | "decompte" | "film" | "pause" | "relecture" | "gardee";
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

export function Recorder(props: Props) {
  const { userId, targetId, title, goal, unit, gesture } = props;
  const friends = props.kind === "quete" ? props.friends : [];
  const home = props.kind === "quete" ? "/" : "/arene";
  const router = useRouter();
  const live = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const mounted = useRef(true);
  const parcel = useRef<Parcel | null>(null);
  const [phase, setPhase] = useState<Phase>("camera");
  const [facing, setFacing] = useState<"user" | "environment">("user");
  const [ready, setReady] = useState(false);
  const [opening, setOpening] = useState(0);
  const [left, setLeft] = useState(0);
  const [filmed, setFilmed] = useState(0);
  const [rest, setRest] = useState(0);
  const [series, setSeries] = useState(1);
  const [clip, setClip] = useState<{ blob: Blob; url: string } | null>(null);
  const [reported, setReported] = useState(props.kind === "quete" ? String(props.total) : "");
  const [judges, setJudges] = useState<string[]>(friends[0] ? [friends[0].id] : []);
  const [challenge, setChallenge] = useState(false);
  // On joue souvent avec les mêmes : le dernier groupe est repris.
  useEffect(() => {
    if (props.kind !== "quete") return;
    try {
      const last = JSON.parse(localStorage.getItem(GROUP) ?? "[]") as string[];
      const known = props.friends.filter((f) => last.includes(f.id)).map((f) => f.id);
      if (known.length) setJudges(known);
    } catch { /* stockage refusé */ }
    // Une seule fois, à l'ouverture.
  }, []);
  const everyone = judges.length === friends.length;
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string>();
  const [coach, setCoach] = useState(false);
  const [count, setCount] = useState<Count | null>(null);
  useEffect(() => { if (props.move) setCoach(coachWanted()); }, [props.move]);
  const switchCoach = () => { wantCoach(!coach); setCoach(!coach); };
  const [safe, setSafe] = useState(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  // Ouvre la caméra tant qu'aucune vidéo n'est en relecture.
  useEffect(() => {
    if (clip) return;
    let cancelled = false;
    setReady(false);
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined")
        return setError("Ce navigateur ne permet pas de filmer. Ouvre RYZELFit dans Chrome ou Safari à jour.");
      try {
        const s = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: facing, width: { ideal: 854 }, height: { ideal: 480 }, frameRate: { ideal: 24, max: 30 } }, audio: false,
        });
        if (cancelled) return s.getTracks().forEach((t) => t.stop());
        stream.current = s;
        // Un appel ou une autre application a pris la caméra : on la rouvre. Pendant un film, l'enregistreur s'arrête seul et garde ce qui est filmé.
        s.getVideoTracks()[0].onended = () => {
          if (cancelled || (recorder.current && recorder.current.state !== "inactive")) return;
          setPhase((p) => p === "decompte" ? "camera" : p);
          setOpening((n) => n + 1);
        };
        if (live.current) live.current.srcObject = s;
        setError(undefined);
        setReady(true);
      } catch (e) {
        if (!cancelled) setError((e as Error).name === "NotAllowedError"
          ? "La caméra est bloquée. Autorise-la dans les réglages du navigateur, puis recharge la page."
          : "La caméra ne répond pas. Ferme les autres applications qui l'utilisent, puis recharge la page.");
      }
    })();
    return () => { cancelled = true; stream.current?.getTracks().forEach((t) => t.stop()); };
  }, [facing, clip, opening]);

  // De retour dans l'application après un appel : la caméra a pu être libérée entre-temps.
  useEffect(() => {
    if (phase !== "camera") return;
    const back = () => { if (!document.hidden && !stream.current?.active) setOpening((n) => n + 1); };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [phase]);

  useEffect(() => () => { if (clip) URL.revokeObjectURL(clip.url); }, [clip]);

  const film = useCallback(() => {
    if (recorder.current?.state === "paused") {
      recorder.current.resume();
      setSeries((n) => n + 1);
      setPhase("film");
      return;
    }
    if (!stream.current?.active) { setPhase("camera"); setOpening((n) => n + 1); return; }
    const mimeType = FORMATS.find((f) => MediaRecorder.isTypeSupported(f));
    const chunks: Blob[] = [];
    let size = 0;
    const r = new MediaRecorder(stream.current, { mimeType, videoBitsPerSecond: 400_000 });
    r.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data);
      size += e.data.size;
      if (size > MAX_BYTES && r.state !== "inactive") r.stop();
    };
    r.onstop = () => {
      const blob = new Blob(chunks, { type: (r.mimeType || mimeType || "video/webm").split(";")[0] });
      if (!blob.size) { setOpening((n) => n + 1); setError("La vidéo est vide. Recommence."); setPhase("camera"); return; }
      parcel.current = null;
      setClip({ blob, url: URL.createObjectURL(blob) });
      setPhase("relecture");
    };
    recorder.current = r;
    r.start(1000);
    setFilmed(0);
    setCount(null);
    setSeries(1);
    setPhase("film");
  }, []);
  const stop = useCallback(() => { if (recorder.current && recorder.current.state !== "inactive") recorder.current.stop(); }, []);
  const pause = useCallback(() => {
    if (recorder.current?.state !== "recording") return;
    recorder.current.pause();
    setRest(0);
    setPhase("pause");
  }, []);
  const countdown = () => { if (props.move && coach) testSound(); setLeft(COUNTDOWN); setPhase("decompte"); };

  // Un seul minuteur pour le décompte, l'enregistrement et le repos.
  useEffect(() => {
    if (phase !== "decompte" && phase !== "film" && phase !== "pause") return;
    const t = setTimeout(() => {
      if (phase === "pause") setRest(rest + 1);
      else if (phase === "film") { if (filmed + 1 < MAX_SECONDS) setFilmed(filmed + 1); else stop(); }
      else if (left > 1) setLeft(left - 1);
      else film();
    }, 1000);
    return () => clearTimeout(t);
  }, [phase, left, filmed, rest, film, stop]);

  // L'écran reste allumé, même pendant le repos : un téléphone verrouillé couperait la caméra.
  const active = phase === "decompte" || phase === "film" || phase === "pause";
  useEffect(() => {
    if (!active) return;
    let lock: WakeLockSentinel | undefined, over = false;
    const hold = () => navigator.wakeLock?.request("screen").then((l) => { if (over) void l.release(); else lock = l; }).catch(() => {});
    // Un appel ou une autre application : la vidéo se met en pause, rien n'est perdu.
    const change = () => { if (document.hidden) pause(); else hold(); };
    hold();
    document.addEventListener("visibilitychange", change);
    return () => { over = true; document.removeEventListener("visibilitychange", change); void lock?.release().catch(() => {}); };
  }, [active, pause]);

  async function send() {
    if (!clip) return;
    const count = Number(reported);
    if (!Number.isInteger(count) || count < 1) return setError("Indique combien tu en as fait.");
    if (props.kind === "quete" && !judges.length) return setError("Choisis au moins un ami pour valider.");
    try { if (props.kind === "quete") localStorage.setItem(GROUP, JSON.stringify(judges)); } catch { /* stockage refusé */ }
    setSending(true);
    setError(undefined);
    // Même chemin à chaque essai : la base reconnaît une preuve déjà reçue.
    const id = parcel.current?.id ?? crypto.randomUUID();
    const p: Parcel = {
      id, userId, kind: props.kind, targetId, title, reported: count, reviewers: judges, challenge, type: clip.blob.type,
      path: `${userId}/${targetId}/${id}.${clip.blob.type === "video/mp4" ? "mp4" : "webm"}`,
      data: parcel.current?.data ?? await clip.blob.arrayBuffer(), uploaded: parcel.current?.uploaded ?? false, createdAt: Date.now(),
    };
    parcel.current = p;
    const kept = await keepParcel(p).then(() => true, () => false);
    if (props.offline) {
      if (kept) return props.onLeave?.();
      setError("Ce téléphone n'a pas pu garder la vidéo. Libère de la place, puis réessaie.");
    } else if (!kept) {
      // Navigation privée ou mémoire pleine : envoi direct, la vidéo reste à l'écran.
      const result = await deliver(p);
      if (!result.error) return router.push(home);
      setError(result.retry ? "L'envoi a été coupé. Garde cette page ouverte et réessaie quand le réseau revient." : result.error);
    } else {
      setSafe(true);
      await flushParcels(userId).catch(console.error);
      // Le joueur a continué sans attendre : la suite s'affiche sur les autres pages.
      if (!mounted.current) return;
      const left = await getParcel(id).catch(() => p);
      if (!left) return router.push(home);
      if (left.error) {
        parcel.current = { ...p, uploaded: left.uploaded };
        await dropParcel(id);
        setError(left.error);
      } else setPhase("gardee");
    }
    setSafe(false);
    setSending(false);
  }

  if (phase === "gardee") {
    return (
      <main className="mx-auto grid max-w-lg gap-5 px-5 py-6">
        <h1 className="text-4xl">Ta vidéo est en sécurité</h1>
        <p>Le réseau a coupé l'envoi. RYZELFit le reprendra tout seul : rouvre l'application avant minuit.</p>
        <Outbox userId={userId} />
        <Link className="btn btn-braise" href={home}>Continuer</Link>
      </main>
    );
  }

  if (phase === "relecture" && clip) {
    return (
      <main className="mx-auto grid max-w-lg gap-5 px-5 py-6">
        <h1 className="text-4xl">Ta preuve : {title}</h1>
        <video src={clip.url} controls playsInline className="max-h-[50dvh] w-full rounded bg-black" />
        <label className="grid gap-2"><span className="font-bold">Total fait, en {UNITS[unit]}</span>
          {coach && props.move && !count?.reps && <span className="text-cendre">Le coach n'a rien compté : il doit te voir en entier, de profil, à deux ou trois mètres.</span>}
          {!!count?.reps && <span>{unit === "secondes"
            ? <>Le coach a compté <b>{count.reps}</b> s, dont <b>{count.good}</b> bien {count.good > 1 ? "tenues" : "tenue"}. Il</>
            : <>Le coach en a vu <b>{count.reps}</b>, dont <b>{count.good}</b> bien {count.good > 1 ? "faites" : "faite"}. Il</>} peut se tromper : corrige si besoin.</span>}
          <input className="champ" type="number" inputMode="numeric" min={1} max={10000} value={reported} onChange={(e) => setReported(e.target.value)} />
        </label>
        {props.kind === "quete" ? <>
          <fieldset><legend className="mb-2 font-bold">Qui valide ?</legend>
            {friends.length > 1 && <button type="button" className="btn btn-pierre mb-2 w-full" onClick={() => setJudges(everyone ? [friends[0].id] : friends.map((f) => f.id))}>
              {everyone ? "Un seul allié" : `Tous mes alliés (${friends.length})`}</button>}
            <div className="grid grid-cols-2 gap-2">
              {friends.map((f) => (
                <label key={f.id} className="choix"><input type="checkbox" checked={judges.includes(f.id)}
                  onChange={() => setJudges(judges.includes(f.id) ? judges.filter((x) => x !== f.id) : [...judges, f.id])} /><span className="truncate">{f.name}</span></label>
              ))}
            </div>
            {judges.length > 1 && <p className="mt-2 text-cendre">Tous doivent valider, et un seul refus suffit à refuser. Sans réponse sous 24 heures, c'est accepté.</p>}
          </fieldset>
          <label className="choix"><input type="checkbox" checked={challenge} onChange={() => setChallenge(!challenge)} />
            <span>{challenge && "✓ "}Défi : leur envoyer aussi la même quête pour aujourd'hui</span></label>
        </> : <p className="text-cendre">Compte seulement ce que tu ajoutes avec cette vidéo. Ton adversaire la jugera.</p>}
        <Message result={{ error }} />
        <button className="btn btn-braise" onClick={send} disabled={sending}>{sending ? "Envoi de la vidéo…" : props.offline ? "Garder pour l'envoi" : "Envoyer la preuve"}</button>
        <button className="btn btn-pierre" disabled={sending} onClick={() => { setError(undefined); setPhase("camera"); setClip(null); }}>Refaire la vidéo</button>
        {safe && <p>Ta vidéo est gardée sur ce téléphone. <Link className="lien" href={home}>Continuer sans attendre</Link></p>}
      </main>
    );
  }

  return (
    <main className="relative mx-auto flex h-dvh max-w-lg flex-col bg-black">
      <video ref={live} autoPlay muted playsInline className={`absolute inset-0 h-full w-full object-cover ${facing === "user" ? "-scale-x-100" : ""}`} />
      <header className="relative flex items-start justify-between gap-4 bg-nuit/85 p-4">
        <div><h1 className="text-2xl">{title}</h1><p>{goal}</p></div>
        {props.onLeave ? <button className="lien" onClick={props.onLeave}>Quitter</button> : <Link className="lien" href={home}>Quitter</Link>}
      </header>
      {props.move && coach && <CoachOverlay key={opening} video={live} move={props.move} mirrored={facing === "user"} counting={phase === "film"} onCount={setCount} />}
      <div className="relative grid grow place-items-center p-6 text-center">
        {phase === "decompte" && <p aria-live="assertive" className="font-titre text-[10rem] leading-none text-os [text-shadow:0_2px_24px_#000]">{left}</p>}
        {error && <div className="bg-nuit p-4 text-left"><Message result={{ error }} /></div>}
      </div>
      <footer className="relative grid gap-3 bg-nuit/85 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {phase === "film" ? <>
          <p className="text-xl"><span className="mr-2 inline-block h-3 w-3 rounded-full bg-sang" />Série {series}, encore {clock(MAX_SECONDS - filmed)}</p>
          <div className="grid grid-cols-2 gap-3">
            <button className="btn btn-braise" onClick={pause}>Pause</button>
            <button className="btn btn-pierre" onClick={stop}>Terminer</button>
          </div>
        </> : phase === "pause" ? <>
          <p className="text-xl"><b className="text-laiton">Repos {clock(rest)}</b>, encore {clock(MAX_SECONDS - filmed)} à filmer</p>
          <div className="grid grid-cols-2 gap-3">
            <button className="btn btn-braise" onClick={countdown}>Série suivante</button>
            <button className="btn btn-pierre" onClick={stop}>Terminer</button>
          </div>
        </> : phase === "decompte" ? <>
          <p className="text-xl">{recorder.current?.state === "paused" ? `Série ${series + 1}, en place` : <>Commence par ce geste : <b className="text-laiton">{gesture.toLowerCase()}</b></>}</p>
          <button className="btn btn-pierre" onClick={() => setPhase(recorder.current?.state === "paused" ? "pause" : "camera")}>Annuler</button>
        </> : <>
          <p className="text-xl">Commence par ce geste : <b className="text-laiton">{gesture.toLowerCase()}</b></p>
          <p>Deux minutes au maximum. Mets en pause entre tes séries : le repos n'est pas filmé.</p>
          {!props.move && <p className="text-cendre">Le coach visuel ne suit pas cet exercice. Il connaît les squats, les fentes, les pompes et le gainage.</p>}
          {props.move && <div>
            <button className="lien" aria-pressed={coach} onClick={switchCoach}>{coach ? "Couper le coach visuel" : "Activer le coach visuel"}</button>
            <p className="text-cendre">{coach ? `Monte le volume, pose ton téléphone à deux ou trois mètres, et mets-toi de profil. ${props.move === "gainage" ? "Bip clair toutes les 10 secondes. Bip grave : corrige." : "Bip clair : bien. Bip grave : corrige."}` : "Il suit tes gestes en vert ou en rouge. 10 Mo à télécharger une fois ; ton image reste sur ton téléphone."}</p>
          </div>}
          <div className="grid grid-cols-[1fr_auto] gap-3">
            <button className="btn btn-braise" disabled={!ready} onClick={countdown}>Filmer dans {COUNTDOWN} secondes</button>
            <button className="btn btn-pierre" onClick={() => setFacing(facing === "user" ? "environment" : "user")}>Retourner</button>
          </div>
        </>}
      </footer>
    </main>
  );
}

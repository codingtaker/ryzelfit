"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { submitProof, submitVersusProof } from "@/app/actions";
import { Message } from "@/components/ui";
import { UNITS, type Unit } from "@/lib/game";
import { supabaseBrowser } from "@/lib/supabase/client";

const MAX_SECONDS = 30;
const COUNTDOWN = 5;
const FORMATS = ["video/mp4;codecs=avc1.42E01E", "video/mp4", "video/webm;codecs=vp8", "video/webm"];

type Props = {
  userId: string; targetId: string; title: string; goal: string; unit: Unit; gesture: string;
} & (
  | { kind: "quete"; total: number; friends: { id: string; name: string }[] }
  // En versus, l'adversaire juge et le total n'est pas prérempli : chacun annonce ce qu'il a fait.
  | { kind: "versus" }
);
type Phase = "camera" | "decompte" | "film" | "relecture";

export function Recorder(props: Props) {
  const { userId, targetId, title, goal, unit, gesture } = props;
  const friends = props.kind === "quete" ? props.friends : [];
  const home = props.kind === "quete" ? "/" : "/arene";
  const router = useRouter();
  const live = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const uploaded = useRef<string | null>(null);
  const [phase, setPhase] = useState<Phase>("camera");
  const [facing, setFacing] = useState<"user" | "environment">("user");
  const [ready, setReady] = useState(false);
  const [left, setLeft] = useState(0);
  const [clip, setClip] = useState<{ blob: Blob; url: string } | null>(null);
  const [reported, setReported] = useState(props.kind === "quete" ? String(props.total) : "");
  const [reviewer, setReviewer] = useState(friends[0]?.id ?? "");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string>();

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
  }, [facing, clip]);

  useEffect(() => () => { if (clip) URL.revokeObjectURL(clip.url); }, [clip]);

  const film = useCallback(() => {
    if (!stream.current?.active) { setPhase("camera"); return; }
    const mimeType = FORMATS.find((f) => MediaRecorder.isTypeSupported(f));
    const chunks: Blob[] = [];
    const r = new MediaRecorder(stream.current, { mimeType, videoBitsPerSecond: 600_000 });
    r.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    r.onstop = () => {
      const blob = new Blob(chunks, { type: (r.mimeType || mimeType || "video/webm").split(";")[0] });
      if (!blob.size) { setError("La vidéo est vide. Recommence."); setPhase("camera"); return; }
      uploaded.current = null;
      setClip({ blob, url: URL.createObjectURL(blob) });
      setPhase("relecture");
    };
    recorder.current = r;
    r.start(1000);
    setLeft(MAX_SECONDS);
    setPhase("film");
  }, []);
  const stop = useCallback(() => { if (recorder.current?.state === "recording") recorder.current.stop(); }, []);

  // Un seul minuteur pour le décompte et l'enregistrement.
  useEffect(() => {
    if (phase !== "decompte" && phase !== "film") return;
    const t = setTimeout(() => {
      if (left > 1) setLeft(left - 1);
      else if (phase === "decompte") film();
      else stop();
    }, 1000);
    return () => clearTimeout(t);
  }, [phase, left, film, stop]);

  async function send() {
    if (!clip) return;
    const count = Number(reported);
    if (!Number.isInteger(count) || count < 1) return setError("Indique combien tu en as fait.");
    setSending(true);
    setError(undefined);
    try {
      if (!uploaded.current) {
        const path = `${userId}/${targetId}/${crypto.randomUUID()}.${clip.blob.type === "video/mp4" ? "mp4" : "webm"}`;
        const { error } = await supabaseBrowser().storage.from("preuves").upload(path, clip.blob, { contentType: clip.blob.type });
        if (error) throw error;
        uploaded.current = path;
      }
      const proof = { path: uploaded.current, reported: count };
      const result = props.kind === "quete"
        ? await submitProof({ ...proof, quest: targetId, reviewer })
        : await submitVersusProof({ ...proof, versus: targetId });
      if (!result.error) return router.push(home);
      setError(result.error);
    } catch {
      setError("L'envoi a été coupé. Ta vidéo est toujours là : réessaie quand le réseau revient.");
    }
    setSending(false);
  }

  if (phase === "relecture" && clip) {
    return (
      <main className="mx-auto grid max-w-lg gap-5 px-5 py-6">
        <h1 className="text-4xl">Ta preuve : {title}</h1>
        <video src={clip.url} controls playsInline className="max-h-[50dvh] w-full rounded bg-black" />
        <label className="grid gap-2"><span className="font-bold">Total fait, en {UNITS[unit]}</span>
          <input className="champ" type="number" inputMode="numeric" min={1} max={10000} value={reported} onChange={(e) => setReported(e.target.value)} />
        </label>
        {props.kind === "quete" ? <label className="grid gap-2"><span className="font-bold">Qui valide ?</span>
          <select className="champ" value={reviewer} onChange={(e) => setReviewer(e.target.value)}>
            {friends.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
          </select>
        </label> : <p className="text-cendre">Compte seulement ce que tu ajoutes avec cette vidéo. Ton adversaire la jugera.</p>}
        <Message result={{ error }} />
        <button className="btn btn-braise" onClick={send} disabled={sending}>{sending ? "Envoi de la vidéo…" : "Envoyer la preuve"}</button>
        <button className="btn btn-pierre" disabled={sending} onClick={() => { setError(undefined); setPhase("camera"); setClip(null); }}>Refaire la vidéo</button>
      </main>
    );
  }

  return (
    <main className="relative mx-auto flex h-dvh max-w-lg flex-col bg-black">
      <video ref={live} autoPlay muted playsInline className={`absolute inset-0 h-full w-full object-cover ${facing === "user" ? "-scale-x-100" : ""}`} />
      <header className="relative flex items-start justify-between gap-4 bg-nuit/85 p-4">
        <div><h1 className="text-2xl">{title}</h1><p>{goal}</p></div>
        <Link className="lien" href={home}>Quitter</Link>
      </header>
      <div className="relative grid grow place-items-center p-6 text-center">
        {phase === "decompte" && <p aria-live="assertive" className="font-titre text-[10rem] leading-none text-os [text-shadow:0_2px_24px_#000]">{left}</p>}
        {error && <div className="bg-nuit p-4 text-left"><Message result={{ error }} /></div>}
      </div>
      <footer className="relative grid gap-3 bg-nuit/85 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {phase === "film"
          ? <p className="text-xl"><span className="mr-2 inline-block h-3 w-3 rounded-full bg-sang" />Il reste {left} secondes</p>
          : <p className="text-xl">Commence par ce geste : <b className="text-laiton">{gesture.toLowerCase()}</b></p>}
        {phase === "film"
          ? <button className="btn btn-pierre" onClick={stop}>Arrêter la vidéo</button>
          : phase === "decompte"
          ? <button className="btn btn-pierre" onClick={() => setPhase("camera")}>Annuler</button>
          : <div className="grid grid-cols-[1fr_auto] gap-3">
              <button className="btn btn-braise" disabled={!ready} onClick={() => { setLeft(COUNTDOWN); setPhase("decompte"); }}>Filmer dans {COUNTDOWN} secondes</button>
              <button className="btn btn-pierre" onClick={() => setFacing(facing === "user" ? "environment" : "user")}>Retourner</button>
            </div>}
      </footer>
    </main>
  );
}

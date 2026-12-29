"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { beepFor, Coach, type Move, type Point, type Verdict } from "@/lib/pose";

export type Count = { reps: number; good: number };
const PREFERENCE = "ryzelfit:coach-visuel";
/** Actif sauf refus : un coach caché derrière un bouton passe pour une panne. L'économiseur de données compte comme un refus. */
export const coachWanted = () => {
  try { const choice = localStorage.getItem(PREFERENCE); if (choice) return choice === "1"; } catch { /* stockage refusé */ }
  return !(navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
};
export const wantCoach = (on: boolean) => { try { localStorage.setItem(PREFERENCE, on ? "1" : "0"); } catch { /* stockage refusé */ } };

const BONES = [[11, 12], [23, 24], [11, 23], [12, 24], [11, 13], [13, 15], [12, 14], [14, 16], [23, 25], [25, 27], [24, 26], [26, 28]];
const COLORS = { attente: "#dcb562", bien: "#4ade80", mal: "#ff3b45" };
const WIDTH = 320;
// Au-delà, le compte peut manquer un geste rapide : on prévient, sans couper.
const SLOW = 350;
// Moins d'une image par seconde : plus rien d'utile.
const TOO_SLOW = 1100;
const ENGINE = ["vision_wasm_module_internal.wasm", "pose_landmarker_lite.task"].map((f) => `/pose/v1/${f}`);
// Taille décompressée des deux fichiers, pour la progression.
const ENGINE_BYTES = 19_571_688;

// Un seul contexte pour toute la page : recréé pendant un film, il resterait muet faute d'appui.
let audio: AudioContext | undefined;
/** Le navigateur ne libère le son qu'après un appui, et le coupe pendant un appel. */
export function unmute() {
  try {
    // Sur iPhone, sans cela, le bouton silencieux coupe les bips.
    const session = (navigator as { audioSession?: { type: string } }).audioSession;
    if (session) session.type = "playback";
    audio ??= new AudioContext();
    return audio.resume().catch(() => {});
  } catch { return Promise.resolve(); }
}
/** Un bip au lancement : le joueur sait tout de suite si son volume est monté. */
export const testSound = () => void unmute().then(() => beep("bien"));

/** Clair et court : bien. Grave et long : à corriger. Le film est muet, les bips ne s'y entendent pas. */
function beep(kind: "bien" | "mal") {
  if (audio?.state !== "running") return;
  const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime, length = kind === "bien" ? 0.12 : 0.4;
  o.type = kind === "bien" ? "sine" : "square";
  o.frequency.value = kind === "bien" ? 1046 : 233;
  // Montée et descente douces, sinon le haut-parleur claque.
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(kind === "bien" ? 0.5 : 0.25, t + 0.01);
  g.gain.linearRampToValueAtTime(0, t + length);
  o.connect(g).connect(audio.destination);
  o.start(t); o.stop(t + length);
}

/** Télécharge le moteur en montrant où il en est. Le téléphone le garde : la fois suivante, c'est immédiat. */
async function fetchEngine(signal: AbortSignal, progress: (percent: number) => void) {
  let done = 0;
  await Promise.all(ENGINE.map(async (url) => {
    const r = await fetch(url, { signal });
    if (!r.ok || !r.body) throw new Error(`moteur ${r.status}`);
    const reader = r.body.getReader();
    for (let part = await reader.read(); !part.done; part = await reader.read()) {
      done += part.value.length;
      progress(Math.min(99, Math.floor(100 * done / ENGINE_BYTES)));
    }
  }));
}

type Reply = { ready?: true; error?: string; time: number; took: number; points: Point[] | null; world: Point[] | null };

/** Squelette posé sur l'image de la caméra. Rien n'est gravé dans la vidéo, et aucune image ne quitte le téléphone. */
export function CoachOverlay({ video, move, mirrored, counting, onCount }: {
  video: RefObject<HTMLVideoElement | null>; move: Move; mirrored: boolean; counting: boolean; onCount: (count: Count) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<"charge" | "pret" | "lent" | "panne">("charge");
  const [percent, setPercent] = useState(0);
  const [laggy, setLaggy] = useState(false);
  const [verdict, setVerdict] = useState<Verdict>();
  const live = useRef({ mirrored, counting, onCount });
  useEffect(() => { live.current = { mirrored, counting, onCount }; });

  useEffect(() => {
    let over = false, timer: ReturnType<typeof setTimeout>, worker: Worker | undefined, watch: ReturnType<typeof setTimeout> | undefined;
    // Avant le film, le coach aide à se placer sans rien compter ; un nouveau départ remet les compteurs à zéro.
    let coach = new Coach(move), started = false, shown = "", last: Verdict | undefined;
    const times: number[] = [];
    const load = new AbortController();
    let failures = 0, greeted = false;
    window.addEventListener("click", unmute, true);
    // Sans nouvelles du moteur, on le dit au lieu de laisser le joueur attendre un bip.
    const expect = (ms: number) => { clearTimeout(watch); watch = setTimeout(() => stop("panne"), ms); };
    const stop = (why: "lent" | "panne") => { if (over) return; over = true; load.abort(); clearTimeout(timer); clearTimeout(watch); worker?.terminate(); clear(); setState(why); };
    const clear = () => { const c = canvas.current; c?.getContext("2d")?.clearRect(0, 0, c.width, c.height); };

    function draw(points: Point[] | null, tone: Verdict["tone"]) {
      const c = canvas.current, v = video.current, g = c?.getContext("2d");
      if (!c || !v || !g) return;
      const scale = Math.min(devicePixelRatio || 1, 2), w = c.clientWidth * scale, h = c.clientHeight * scale;
      if (c.width !== Math.round(w) || c.height !== Math.round(h)) { c.width = Math.round(w); c.height = Math.round(h); }
      g.clearRect(0, 0, c.width, c.height);
      if (!points || !v.videoWidth) return;
      // Même cadrage que la vidéo : elle remplit l'écran et déborde (object-cover).
      const zoom = Math.max(w / v.videoWidth, h / v.videoHeight), vw = v.videoWidth * zoom, vh = v.videoHeight * zoom;
      const place = (p: Point) => [(w - vw) / 2 + p.x * vw, (h - vh) / 2 + p.y * vh] as const;
      g.lineCap = "round";
      // Un liseré sombre garde la ligne lisible sur un fond clair.
      for (const [color, size] of [["rgba(9,19,23,.7)", 11], [COLORS[tone], 6]] as const) {
        g.strokeStyle = color; g.lineWidth = size * scale;
        for (const [a, b] of BONES) {
          if (points[a].visibility < 0.5 || points[b].visibility < 0.5) continue;
          g.beginPath(); g.moveTo(...place(points[a])); g.lineTo(...place(points[b])); g.stroke();
        }
      }
    }

    // Certains téléphones refusent de lire la vidéo directement : on passe alors par un dessin.
    let sheet: HTMLCanvasElement | undefined;
    async function capture(v: HTMLVideoElement) {
      const size = { resizeWidth: WIDTH, resizeHeight: Math.round(WIDTH * v.videoHeight / v.videoWidth) };
      if (!sheet) try { return await createImageBitmap(v, size); } catch { sheet = document.createElement("canvas"); }
      sheet.width = size.resizeWidth; sheet.height = size.resizeHeight;
      sheet.getContext("2d")!.drawImage(v, 0, 0, sheet.width, sheet.height);
      return createImageBitmap(sheet);
    }

    async function look() {
      const v = video.current;
      if (over || !worker) return;
      if (!v || v.readyState < 2 || !v.videoWidth || document.hidden) { timer = setTimeout(look, 200); return; }
      try {
        const image = await capture(v);
        if (over) return image.close();
        failures = 0;
        expect(20_000);
        worker.postMessage({ image, time: Math.round(performance.now()) }, [image]);
      } catch (e) {
        if (++failures >= 25) { console.error("Coach visuel", e); return stop("panne"); }
        timer = setTimeout(look, 200);
      }
    }

    function start() {
      if (over) return;
      worker = new Worker("/pose/v1/worker.js", { type: "module" });
      expect(60_000);
      worker.onerror = () => stop("panne");
      worker.onmessage = ({ data }: MessageEvent<Reply>) => {
        if (over) return;
        if (data.error) { console.error("Coach visuel", data.error); return stop("panne"); }
        if (data.ready) { clearTimeout(watch); setState("pret"); return void look(); }
        times.push(data.took);
        clearTimeout(watch);
        // Les premières images servent de mise en route.
        if (times.length === 20) {
          const usual = times.slice(5).sort((a, b) => a - b)[7];
          if (usual > TOO_SLOW) return stop("lent");
          setLaggy(usual > SLOW);
        }
        const now = live.current, v = video.current;
        if (now.counting && !started) { coach = new Coach(move); started = true; last = undefined; now.onCount({ reps: 0, good: 0 }); }
        // Pendant la pause, les gestes ne comptent pas.
        const resting = started && !now.counting;
        const next: Verdict = resting ? { reps: 0, good: 0, ...last, tone: "attente", hint: "Repos" }
          : coach.read(data.points, data.world, data.time, v?.videoWidth ? v.videoWidth / v.videoHeight : 1);
        const sound = started && !resting ? beepFor(last, next, move === "gainage" ? 10 : 1) : null;
        if (sound) beep(sound);
        // Le joueur est loin de l'écran : un bip lui dit qu'il est bien cadré.
        else if (!greeted && next.tone === "bien") { greeted = true; beep("bien"); }
        last = next;
        draw(data.points, next.tone);
        const key = next.tone + next.hint + next.reps + next.good;
        if (key !== shown) { shown = key; setVerdict(next); if (started) now.onCount({ reps: next.reps, good: next.good }); }
        // Laisse souffler le téléphone : douze images par seconde au plus.
        timer = setTimeout(look, Math.max(15, 80 - data.took));
      };
      worker.postMessage({});
    }
    // Un réseau lent n'est pas une panne : on n'abandonne qu'après une minute sans rien recevoir.
    expect(60_000);
    fetchEngine(load.signal, (p) => { expect(60_000); setPercent(p); }).then(start).catch((e) => { if (!over) console.error("Coach visuel", e); stop("panne"); });
    return () => { window.removeEventListener("click", unmute, true); load.abort(); over = true; clearTimeout(timer); clearTimeout(watch); worker?.terminate(); };
  }, [move, video]);

  const color = verdict ? COLORS[verdict.tone] : COLORS.attente;
  return (
    <>
      <canvas ref={canvas} aria-hidden className={`pointer-events-none absolute inset-0 h-full w-full ${mirrored ? "-scale-x-100" : ""}`} />
      <div className="relative border-l-8 bg-nuit/85 px-4 py-2" style={{ borderColor: color }}>
        {state === "charge" && <p>Le coach se prépare : <b>{percent} %</b>. Attends-le avant de filmer. Il ne se télécharge qu'une fois (10 Mo).</p>}
        {state === "lent" && <p>Ce téléphone est trop lent pour le coach. Ta vidéo continue sans lui.</p>}
        {state === "panne" && <p>Le coach n'a pas pu démarrer. Vérifie ton réseau et rouvre cette page, ou filme-toi sans lui.</p>}
        {state === "pret" && <div className="flex items-center justify-between gap-4">
          <p className="text-2xl font-bold leading-tight" style={{ color }}>{verdict?.hint ?? "Place-toi en entier dans l'image"}</p>
          {counting && <p className="font-titre text-5xl font-bold leading-none" aria-label={`${verdict?.reps ?? 0} ${move === "gainage" ? "secondes" : "répétitions"}`}>{verdict?.reps ?? 0}</p>}
        </div>}
        {state === "pret" && laggy && <p>Ton téléphone est un peu lent : fais des gestes calmes.</p>}
      </div>
    </>
  );
}

"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { Coach, type Move, type Point, type Verdict } from "@/lib/pose";

export type Count = { reps: number; good: number };
const PREFERENCE = "ryzelfit:coach-visuel";
export const coachWanted = () => { try { return localStorage.getItem(PREFERENCE) === "1"; } catch { return false; } };
export const wantCoach = (on: boolean) => { try { localStorage.setItem(PREFERENCE, on ? "1" : "0"); } catch { /* stockage refusé */ } };

const BONES = [[11, 12], [23, 24], [11, 23], [12, 24], [11, 13], [13, 15], [12, 14], [14, 16], [23, 25], [25, 27], [24, 26], [26, 28]];
const COLORS = { attente: "#dcb562", bien: "#4ade80", mal: "#ff3b45" };
const WIDTH = 320;
// Au-delà, le retour arrive trop tard pour servir et le téléphone chauffe.
const TOO_SLOW = 350;

type Reply = { ready?: true; error?: string; time: number; took: number; points: Point[] | null; world: Point[] | null };

/** Squelette posé sur l'image de la caméra. Rien n'est gravé dans la vidéo, et aucune image ne quitte le téléphone. */
export function CoachOverlay({ video, move, mirrored, counting, onCount }: {
  video: RefObject<HTMLVideoElement | null>; move: Move; mirrored: boolean; counting: boolean; onCount: (count: Count) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<"charge" | "pret" | "lent" | "panne">("charge");
  const [verdict, setVerdict] = useState<Verdict>();
  const live = useRef({ mirrored, counting, onCount });
  useEffect(() => { live.current = { mirrored, counting, onCount }; });

  useEffect(() => {
    let over = false, timer: ReturnType<typeof setTimeout>, worker: Worker | undefined, watch: ReturnType<typeof setTimeout> | undefined;
    // Avant le film, le coach aide à se placer sans rien compter ; un nouveau départ remet les compteurs à zéro.
    let coach = new Coach(move), started = false, shown = "", last: Verdict | undefined;
    const times: number[] = [];
    const stop = (why: "lent" | "panne") => { if (over) return; over = true; clearTimeout(timer); clearTimeout(watch); worker?.terminate(); clear(); setState(why); };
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

    async function look() {
      const v = video.current;
      if (over || !worker) return;
      if (!v || v.readyState < 2 || !v.videoWidth || document.hidden) { timer = setTimeout(look, 200); return; }
      try {
        const image = await createImageBitmap(v, { resizeWidth: WIDTH, resizeHeight: Math.round(WIDTH * v.videoHeight / v.videoWidth) });
        if (over) return image.close();
        worker.postMessage({ image, time: Math.round(performance.now()) }, [image]);
      } catch { timer = setTimeout(look, 200); }
    }

    try {
      worker = new Worker("/pose/v1/worker.js", { type: "module" });
      // Réseau trop faible : on se filme quand même.
      watch = setTimeout(() => stop("panne"), 90_000);
      worker.onerror = () => stop("panne");
      worker.onmessage = ({ data }: MessageEvent<Reply>) => {
        if (over) return;
        if (data.error) { console.error("Coach visuel", data.error); return stop("panne"); }
        if (data.ready) { clearTimeout(watch); setState("pret"); return void look(); }
        times.push(data.took);
        // Les premières images servent de mise en route.
        if (times.length === 20 && times.slice(5).sort((a, b) => a - b)[7] > TOO_SLOW) return stop("lent");
        const now = live.current, v = video.current;
        if (now.counting && !started) { coach = new Coach(move); started = true; now.onCount({ reps: 0, good: 0 }); }
        // Pendant la pause, les gestes ne comptent pas.
        const resting = started && !now.counting;
        const next: Verdict = resting ? { reps: 0, good: 0, ...last, tone: "attente", hint: "Repos" }
          : coach.read(data.points, data.world, data.time, v?.videoWidth ? v.videoWidth / v.videoHeight : 1);
        last = next;
        draw(data.points, next.tone);
        const key = next.tone + next.hint + next.reps + next.good;
        if (key !== shown) { shown = key; setVerdict(next); if (started) now.onCount({ reps: next.reps, good: next.good }); }
        // Laisse souffler le téléphone : douze images par seconde au plus.
        timer = setTimeout(look, Math.max(15, 80 - data.took));
      };
      worker.postMessage({});
    } catch { stop("panne"); }
    return () => { over = true; clearTimeout(timer); clearTimeout(watch); worker?.terminate(); };
  }, [move, video]);

  const color = verdict ? COLORS[verdict.tone] : COLORS.attente;
  return (
    <>
      <canvas ref={canvas} aria-hidden className={`pointer-events-none absolute inset-0 h-full w-full ${mirrored ? "-scale-x-100" : ""}`} />
      <div className="relative border-l-8 bg-nuit/85 px-4 py-2" style={{ borderColor: color }}>
        {state === "charge" && <p>Le coach se prépare. La première fois, il télécharge environ 10 Mo.</p>}
        {state === "lent" && <p>Ce téléphone est trop lent pour le coach. Ta vidéo continue sans lui.</p>}
        {state === "panne" && <p>Le coach n'a pas pu démarrer. Tu peux te filmer sans lui.</p>}
        {state === "pret" && <div className="flex items-center justify-between gap-4">
          <p className="text-2xl font-bold leading-tight" style={{ color }}>{verdict?.hint ?? "Place-toi en entier dans l'image"}</p>
          {counting && <p className="font-titre text-5xl font-bold leading-none" aria-label={`${verdict?.reps ?? 0} répétitions`}>{verdict?.reps ?? 0}</p>}
        </div>}
      </div>
    </>
  );
}

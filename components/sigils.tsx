import type { QuestStatus } from "@/lib/game";
import { rankOf, nf } from "@/lib/game";

const WAX = "M32 3c6 0 8 4 13 6s10 2 12 7-1 9 1 15 4 9 0 14-9 5-13 9-7 8-13 7-9-4-15-5-11 0-13-6 1-10-1-16-5-9-1-14 9-4 13-8 10-9 17-9z";

const SEAL: Record<QuestStatus, { label: string; color: string; glyph: React.ReactNode }> = {
  a_faire: { label: "À faire", color: "none", glyph: null },
  en_attente: { label: "Preuve envoyée, en attente de validation", color: "var(--color-laiton)",
    glyph: <path d="M23 19h18M23 45h18M25 19c0 8 14 10 14 13s-14 5-14 13M39 19c0 8-14 10-14 13s14 5 14 13" /> },
  validee: { label: "Validée", color: "var(--color-mousse)", glyph: <path d="M21 33l8 8 15-18" /> },
  refusee: { label: "Refusée", color: "var(--color-sang)", glyph: <path d="M23 23l18 18M41 23L23 41" /> },
};

/** Le sceau de cire : seul indicateur d'état d'une quête. */
export function Seal({ status, stamp, size = 56 }: { status: QuestStatus; stamp?: boolean; size?: number }) {
  const s = SEAL[status];
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} role="img" aria-label={s.label} className={`shrink-0 ${stamp ? "coup" : ""}`}>
      <path d={WAX} fill={s.color} stroke={s.color === "none" ? "var(--color-joint)" : "none"} strokeWidth="2" strokeDasharray="4 4" />
      <g fill="none" stroke="var(--color-nuit)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">{s.glyph}</g>
    </svg>
  );
}

export function RankSigil({ xp, size = 72 }: { xp: number; size?: number }) {
  const { letter } = rankOf(xp);
  return (
    <svg viewBox="0 0 80 88" width={size} height={size * 1.1} role="img" aria-label={`Rang ${letter}`} className="shrink-0">
      <path d="M40 2l35 17v32c0 17-15 27-35 35C20 78 5 68 5 51V19z" fill="var(--color-dalle)" stroke="var(--color-laiton)" strokeWidth="2.5" />
      <text x="40" y="60" textAnchor="middle" fontFamily="var(--font-titre)" fontWeight="700" fontSize="50" fill="var(--color-laiton)">{letter}</text>
    </svg>
  );
}

export function XpWick({ xp }: { xp: number }) {
  const { progress, next } = rankOf(xp);
  return (
    <div>
      <div className="meche" role="progressbar" aria-label="Progression vers le rang suivant" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
        <i style={{ width: `${Math.max(progress * 100, 3)}%` }} />
      </div>
      <p className="mt-2 flex justify-between text-base text-cendre">
        <span>{nf.format(xp)} XP</span>
        <span>{next ? `Encore ${nf.format(next.xp - xp)} avant le rang ${next.letter}` : "Rang maximum atteint"}</span>
      </p>
    </div>
  );
}

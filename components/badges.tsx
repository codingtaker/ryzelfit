import { markBadgesSeen } from "@/app/actions";
import { BADGES } from "@/lib/game";
import { Submit } from "./ui";

type Badge = (typeof BADGES)[number];

export function BadgeMark({ badge, won, stamp }: { badge: Badge; won: boolean; stamp?: boolean }) {
  return (
    <svg viewBox="0 0 80 80" width="72" height="72" aria-hidden className={stamp ? "coup" : ""}>
      <path d="M40 3l11 10 15-1 1 15 10 13-10 13-1 15-15-1-11 10-11-10-15 1-1-15L3 40l10-13 1-15 15 1z"
        fill={won ? "var(--color-laiton)" : "none"} stroke={won ? "none" : "var(--color-joint)"} strokeWidth="2.5" strokeDasharray="5 5" />
      <text x="40" y="50" textAnchor="middle" fontFamily="var(--font-titre)" fontWeight="800" fontSize="28"
        fill={won ? "var(--color-nuit)" : "var(--color-joint)"}>{badge.mark}</text>
    </svg>
  );
}

export function NewBadges({ ids }: { ids: string[] }) {
  const badges = BADGES.filter((b) => ids.includes(b.id));
  return (
    <section role="status" className="contrat mt-6 p-5">
      <h2 className="text-2xl">{badges.length > 1 ? "Nouveaux badges" : "Nouveau badge"}</h2>
      <ul className="my-3 grid gap-3">
        {badges.map((b) => <li key={b.id} className="flex items-center gap-4"><BadgeMark badge={b} won stamp /><span><b className="text-xl">{b.name}</b><br />{b.how}</span></li>)}
      </ul>
      <form action={markBadgesSeen} className="grid"><Submit className="btn-pierre">Ranger dans mon profil</Submit></form>
    </section>
  );
}

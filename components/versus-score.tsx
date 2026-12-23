import { nf, percent, UNITS, type Versus } from "@/lib/game";

/** Les deux scores, mesurés sur la même échelle. */
export function VersusScore({ versus: v, me, rival }: { versus: Versus; me: string; rival: string }) {
  const fair = v.mode === "equitable";
  const members = [...v.challenge_members].sort((a, b) => Number(b.user_id === me) - Number(a.user_id === me));
  const scale = fair ? 150 : Math.max(1, ...members.map((m) => m.total));
  return (
    <ul className="grid gap-3">
      {members.map((m) => {
        const score = fair ? m.percent : m.total;
        const mine = m.user_id === me;
        return (
          <li key={m.user_id}>
            <p className="flex items-baseline justify-between gap-3">
              <span className={`min-w-0 truncate ${mine ? "font-bold" : ""}`}>{mine ? "Toi" : rival}</span>
              <span className="shrink-0 text-xl font-bold">{fair ? percent(score) : `${nf.format(score)} ${UNITS[v.exercises.unit]}`}</span>
            </p>
            <div className="mt-1 h-2 overflow-hidden rounded bg-joint" aria-hidden>
              <div className={`h-full rounded ${mine ? "bg-laiton" : "bg-cendre"}`} style={{ width: `${(score / scale) * 100}%` }} />
            </div>
            {fair && <p className="text-base text-cendre">{nf.format(m.total)} sur {nf.format(m.goal)} {UNITS[v.exercises.unit]}</p>}
          </li>
        );
      })}
    </ul>
  );
}

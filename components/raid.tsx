import { endTime, nf, type Raid } from "@/lib/game";

/** Points de vie restants, puis la part de chaque équipier. */
export function RaidScore({ raid, me }: { raid: Raid; me: string }) {
  const hp = raid.hp ?? 0;
  const left = Math.max(0, hp - raid.damage);
  const team = raid.raid_members.filter((m) => m.answer === "accepte").sort((a, b) => b.damage - a.damage);
  return (
    <div className="grid gap-3">
      <div>
        <p className="flex items-baseline justify-between gap-3">
          <span>Points de vie</span><span className="text-xl font-bold">{nf.format(left)} sur {nf.format(hp)}</span>
        </p>
        <div className="mt-1 h-3 overflow-hidden rounded bg-joint" aria-hidden>
          <div className="h-full rounded bg-braise" style={{ width: `${hp ? (left / hp) * 100 : 0}%` }} />
        </div>
      </div>
      <ul>
        {team.map((m) => (
          <li key={m.user_id} className="flex items-baseline justify-between gap-3">
            <span className={`min-w-0 truncate ${m.user_id === me ? "font-bold" : ""}`}>{m.user_id === me ? "Toi" : m.username}</span>
            <span className="shrink-0">{nf.format(m.damage)} {m.damage > 1 ? "points" : "point"}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function RaidDeadline({ raid, timezone }: { raid: Raid; timezone: string }) {
  const over = Date.parse(raid.ends_at!) <= Date.now();
  return <p className="text-cendre">{over ? "Temps écoulé. Les dernières vidéos attendent leur verdict." : `Fin ${endTime(raid.ends_at!, timezone)}`}</p>;
}

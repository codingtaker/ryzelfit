"use client";

import { startTransition, useActionState, useState } from "react";
import { createRaid } from "@/app/actions";
import { Message } from "@/components/ui";
import { days, nf, RAID_DAYS, RAID_RULE, RAID_XP, raidHp, type Boss } from "@/lib/game";

type Props = { mine: number; bosses: Boss[]; friends: { id: string; name: string; daily: number }[] };
const HINTS: Record<string, string> = {
  loup: "Pour un premier raid, ou une semaine chargée.",
  golem: "Tombe si chacun suit son programme.",
  hydre: "Demande plus que le programme.",
};

export function RaidForm({ mine, bosses, friends }: Props) {
  const [result, action, pending] = useActionState(createRaid, {});
  const [allies, setAllies] = useState<string[]>(friends.length === 1 ? [friends[0].id] : []);
  const [boss, setBoss] = useState("golem");
  const [duration, setDuration] = useState(5);
  const team = [mine, ...friends.filter((f) => allies.includes(f.id)).map((f) => f.daily)];

  return (
    <form className="mt-6 grid gap-7" onSubmit={(e) => { e.preventDefault(); const data = new FormData(e.currentTarget); startTransition(() => action(data)); }}>
      <fieldset><legend className="mb-2 font-bold">Ton équipe, quatre alliés au maximum</legend>
        <div className="grid gap-2">
          {friends.map((f) => {
            const on = allies.includes(f.id);
            return (
              <label key={f.id} className="choix">
                <input type="checkbox" name="allies" value={f.id} checked={on} disabled={!on && allies.length >= 4}
                  onChange={() => setAllies(on ? allies.filter((x) => x !== f.id) : [...allies, f.id])} />
                <span className="truncate">{f.name}</span>
              </label>
            );
          })}
        </div>
      </fieldset>
      <fieldset><legend className="mb-2 font-bold">Durée</legend>
        <div className="grid grid-cols-3 gap-2">
          {RAID_DAYS.map((n) => (
            <label key={n} className="choix"><input type="radio" name="days" value={n} checked={duration === n} onChange={() => setDuration(n)} /><span className="px-2! text-center">{days(n)}</span></label>
          ))}
        </div>
      </fieldset>
      <fieldset><legend className="mb-2 font-bold">Boss</legend>
        <div className="grid gap-2">
          {bosses.map((b) => (
            <label key={b.id} className="choix"><input type="radio" name="boss" value={b.id} checked={boss === b.id} onChange={() => setBoss(b.id)} />
              <span><b className="block">{b.name}</b><span className="text-cendre">{HINTS[b.id]}</span>
                {team.length > 1 && <span className="block">{nf.format(raidHp(team, duration, b.factor))} points de vie</span>}</span></label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-2 text-cendre">
        <p>Vos quêtes et versus validés frappent le boss, rien de plus à filmer. {RAID_RULE}</p>
        <p>S'il tombe à temps, chaque équipier qui a frappé gagne {RAID_XP} XP. Ses points de vie s'ajustent si un allié refuse.</p>
      </div>
      <Message result={result} />
      <button className="btn btn-braise" disabled={pending || !allies.length}>{pending ? "Un instant…" : allies.length ? "Appeler mon équipe" : "Choisis un allié"}</button>
    </form>
  );
}

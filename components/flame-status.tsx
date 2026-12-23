import { days, type Flames } from "@/lib/game";
import { Flame } from "./logo";

export function FlameStatus({ flame, rest }: { flame: Flames; rest: boolean }) {
  const { streak, jokers, done_today } = flame;
  const hint = done_today ? "Ta journée est comptée."
    : streak === 0 ? "Envoie une preuve pour l'allumer."
    : rest ? "Le repos prévu la garde allumée."
    : jokers > 0 ? "Une quête avant minuit, sinon un joker sera utilisé." : "Une quête avant minuit, ou elle s'éteint.";
  return (
    <div className="mt-5 flex items-center gap-4">
      <Flame lit={done_today || (rest && streak > 0)} size={52} />
      <div>
        <p className="text-xl font-bold">{streak ? `Flamme de ${days(streak)}` : "Ta flamme est éteinte"}</p>
        <p className="text-cendre">{hint}{jokers > 0 && ` ${jokers} joker${jokers > 1 ? "s" : ""} en réserve.`}</p>
      </div>
    </div>
  );
}

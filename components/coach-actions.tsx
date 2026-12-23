"use client";

import { useState, useTransition } from "react";
import { askCoach, clearPain, disableCoach, enableCoach, rateWeek, reportPain, type Result } from "@/app/actions";
import { FEELINGS } from "@/lib/game";
import { Message } from "./ui";

function useAction() {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<Result>({});
  const run = (action: () => Promise<Result>) => start(async () => setResult((await action()) ?? {}));
  return { pending, result, run };
}

/** Un seul composant pour tous les états : le message reste affiché après l'action. */
export function CoachSwitch({ enabled, canAsk }: { enabled: boolean; canAsk: boolean }) {
  const { pending, result, run } = useAction();
  return (
    <div className="mt-4 grid gap-3">
      <Message result={result} />
      {!enabled && <button className="btn btn-braise" disabled={pending} onClick={() => run(enableCoach)}>{pending ? "Le coach réfléchit, jusqu'à une minute…" : "Activer le coach IA"}</button>}
      {enabled && canAsk && <button className="btn btn-braise" disabled={pending} onClick={() => run(askCoach)}>{pending ? "Le coach réfléchit, jusqu'à une minute…" : "Préparer ma semaine"}</button>}
      {enabled && <button className="lien justify-self-start" disabled={pending} onClick={() => run(disableCoach)}>Couper le coach IA</button>}
    </div>
  );
}

export function WeekFeeling({ program, value }: { program: string; value: string | null }) {
  const { pending, result, run } = useAction();
  return <>
    <div className="mt-3 grid grid-cols-3 gap-2" role="group" aria-label="Ton ressenti">
      {FEELINGS.map(([id, label]) => (
        <button key={id} aria-pressed={value === id} disabled={pending} onClick={() => run(() => rateWeek(program, id))}
          className={`btn btn-pierre ${value === id ? "border-laiton text-laiton" : ""}`}>{label}</button>
      ))}
    </div>
    <Message result={result} />
  </>;
}

export function PainButton({ exercise }: { exercise: string }) {
  const [asking, setAsking] = useState(false);
  const { pending, result, run } = useAction();
  if (!asking) return <button className="lien mt-1 text-cendre" onClick={() => setAsking(true)}>Cet exercice me fait mal</button>;
  return (
    <div className="mt-3 grid gap-3">
      <p>Arrête cet exercice. Il sera retiré de ton programme jusqu'à ce que tu le remettes.</p>
      <Message result={result} />
      <div className="grid grid-cols-2 gap-3">
        <button className="btn btn-pierre" disabled={pending} onClick={() => setAsking(false)}>Garder</button>
        <button className="btn btn-braise" disabled={pending} onClick={() => run(() => reportPain(exercise))}>Retirer</button>
      </div>
    </div>
  );
}

export function PainClear({ exercise, name }: { exercise: string; name: string }) {
  const { pending, result, run } = useAction();
  return <>
    <button className="lien" disabled={pending} aria-label={`Remettre ${name} dans mon programme`} onClick={() => run(() => clearPain(exercise))}>Remettre</button>
    <Message result={result} />
  </>;
}

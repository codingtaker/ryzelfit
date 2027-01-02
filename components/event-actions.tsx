"use client";

import { useState, useTransition } from "react";
import { blockRival, joinEvent, leaveEvent, startEventStep, type Result } from "@/app/actions";
import { Report } from "./report";
import { Message } from "./ui";

function useAction() {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<Result>({});
  const run = (action: () => Promise<Result>) => start(async () => setResult(await action()));
  return { pending, result, run };
}

export function JoinEvent({ id }: { id: string }) {
  const { pending, result, run } = useAction();
  return <><Message result={result} /><button className="btn btn-braise" disabled={pending} onClick={() => run(() => joinEvent(id))}>{pending ? "Un instant…" : "Participer au défi"}</button></>;
}

export function StartStep({ event, step, main }: { event: string; step: number; main: boolean }) {
  const { pending, result, run } = useAction();
  return <><Message result={result} /><button className={`btn ${main ? "btn-braise" : "btn-pierre"}`} disabled={pending} onClick={() => run(() => startEventStep(event, step))}>
    {pending ? "Un instant…" : main ? "Faire cette étape aujourd'hui" : "Refaire cette étape"}</button></>;
}

export function LeaveEvent({ id }: { id: string }) {
  const { pending, result, run } = useAction();
  const [asked, setAsked] = useState(false);
  if (!asked) return <button className="lien mt-6 text-cendre" onClick={() => setAsked(true)}>Quitter le défi</button>;
  return (
    <div className="mt-6 grid gap-3 border-l-4 border-joint pl-4">
      <p>Tu disparais du classement. Ton XP et tes séances restent, et tu peux revenir jusqu'à la fin du défi.</p>
      <Message result={result} />
      <div className="grid grid-cols-2 gap-3">
        <button className="btn btn-pierre" disabled={pending} onClick={() => setAsked(false)}>Rester</button>
        <button className="btn btn-braise" disabled={pending} onClick={() => run(() => leaveEvent(id))}>Quitter</button>
      </div>
    </div>
  );
}

/** Un inconnu du classement : on peut le masquer ou le signaler, comme un allié. */
export function RivalMenu({ id, name }: { id: string; name: string }) {
  const { pending, result, run } = useAction();
  const [open, setOpen] = useState(false);
  if (!open) return <button className="lien shrink-0 text-cendre" aria-label={`Bloquer ou signaler ${name}`} onClick={() => setOpen(true)}>Gérer</button>;
  return (
    <div className="grid basis-full gap-3 border-l-4 border-joint pl-4">
      <p><b>Bloquer</b> : vous ne vous verrez plus dans les classements et vous ne pourrez plus devenir alliés. {name} n'est pas prévenu.</p>
      <Message result={result} />
      <button className="btn btn-pierre" disabled={pending} onClick={() => run(() => blockRival(id))}>Bloquer {name}</button>
      <Report target={{ player: id }} name={name} />
      <button className="lien justify-self-start text-cendre" disabled={pending} onClick={() => setOpen(false)}>Fermer</button>
    </div>
  );
}

"use client";

import { useState, useTransition } from "react";
import { answerRaid, answerVersus, cancelRaid, cancelVersus, launchRaid, type Result } from "@/app/actions";
import { Message } from "./ui";

function useAction() {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  const run = (action: () => Promise<Result>) => start(async () => setError((await action()).error));
  return { pending, error, run };
}

export function VersusAnswer({ id, raid }: { id: string; raid?: boolean }) {
  const answer = raid ? answerRaid : answerVersus;
  const { pending, error, run } = useAction();
  return <>
    <Message result={{ error }} />
    <div className="mt-2 grid grid-cols-[1fr_2fr] gap-3">
      <button className="btn btn-pierre" disabled={pending} onClick={() => run(() => answer(id, false))}>Refuser</button>
      <button className="btn btn-braise" disabled={pending} onClick={() => run(() => answer(id, true))}>Accepter</button>
    </div>
  </>;
}

export function VersusCancel({ id }: { id: string }) {
  const { pending, error, run } = useAction();
  return <>
    <Message result={{ error }} />
    <button className="lien justify-self-start" disabled={pending} onClick={() => run(() => cancelVersus(id))}>Annuler le défi</button>
  </>;
}

export function RaidOwner({ id, ready }: { id: string; ready: boolean }) {
  const { pending, error, run } = useAction();
  return <>
    <Message result={{ error }} />
    {ready && <button className="btn btn-braise" disabled={pending} onClick={() => run(() => launchRaid(id))}>Partir sans attendre</button>}
    <button className="lien justify-self-start" disabled={pending} onClick={() => run(() => cancelRaid(id))}>Annuler le raid</button>
  </>;
}

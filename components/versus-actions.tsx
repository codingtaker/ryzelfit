"use client";

import { useState, useTransition } from "react";
import { answerVersus, cancelVersus, type Result } from "@/app/actions";
import { Message } from "./ui";

function useAction() {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  const run = (action: () => Promise<Result>) => start(async () => setError((await action()).error));
  return { pending, error, run };
}

export function VersusAnswer({ id }: { id: string }) {
  const { pending, error, run } = useAction();
  return <>
    <Message result={{ error }} />
    <div className="mt-2 grid grid-cols-[1fr_2fr] gap-3">
      <button className="btn btn-pierre" disabled={pending} onClick={() => run(() => answerVersus(id, false))}>Refuser</button>
      <button className="btn btn-braise" disabled={pending} onClick={() => run(() => answerVersus(id, true))}>Accepter</button>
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

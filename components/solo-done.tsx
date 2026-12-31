"use client";

import { useState, useTransition } from "react";
import { completeSolo, type Result } from "@/app/actions";
import { Message } from "./ui";

/** Deux appuis : une quête terminée ne se reprend pas. */
export function SoloDone({ id, goal }: { id: string; goal: string }) {
  const [asked, setAsked] = useState(false);
  const [pending, start] = useTransition();
  const [result, setResult] = useState<Result>({});
  return (
    <div className="mt-4 grid gap-3">
      {asked ? <>
        <p className="text-xl" role="status">Tu as bien fait {goal} ?</p>
        <div className="flex gap-3">
          <button className="btn btn-pierre" disabled={pending} onClick={() => setAsked(false)}>Pas encore</button>
          <button className="btn btn-braise grow" disabled={pending} onClick={() => start(async () => setResult(await completeSolo(id)))}>Oui, c'est fait</button>
        </div>
      </> : <button className="btn btn-braise" onClick={() => setAsked(true)}>J'ai fini cette quête</button>}
      <Message result={result} />
    </div>
  );
}

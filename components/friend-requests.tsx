"use client";

import { useState, useTransition } from "react";
import { answerRequest, cancelRequest, type Result } from "@/app/actions";
import { levelName, type FriendRequest } from "@/lib/game";
import { Avatar } from "./avatar";
import { Message } from "./ui";

export function FriendRequests({ requests }: { requests: FriendRequest[] }) {
  const received = requests.filter((r) => !r.sent);
  const sent = requests.filter((r) => r.sent);
  return <>
    {received.length > 0 && (
      <section className="mt-6">
        <h2 className="text-2xl">{received.length > 1 ? "Demandes reçues" : "Demande reçue"}</h2>
        <p className="mt-1 text-cendre">Un allié peut voir et juger les vidéos que tu lui envoies. Accepte seulement les gens que tu connais.</p>
        <ul className="divide-y divide-joint">{received.map((r) => <Received key={r.player} request={r} />)}</ul>
      </section>
    )}
    {sent.length > 0 && (
      <section className="mt-6">
        <h2 className="text-2xl">{sent.length > 1 ? "Demandes envoyées" : "Demande envoyée"}</h2>
        <ul className="divide-y divide-joint">{sent.map((r) => <Sent key={r.player} request={r} />)}</ul>
      </section>
    )}
  </>;
}

function useAction() {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<Result>({});
  return { pending, result, run: (action: () => Promise<Result>) => start(async () => setResult(await action())) };
}

function Received({ request: r }: { request: FriendRequest }) {
  const { pending, result, run } = useAction();
  return (
    <li className="grid gap-3 py-4">
      <div className="flex items-center gap-4">
        <Avatar value={r.avatar} size={56} />
        <div className="min-w-0"><p className="truncate text-xl font-bold">{r.username}</p><p className="text-cendre">{levelName(r.level)}</p></div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <button className="btn btn-pierre" disabled={pending} aria-label={`Refuser ${r.username}`} onClick={() => run(() => answerRequest(r.player, false))}>Refuser</button>
        <button className="btn btn-braise" disabled={pending} aria-label={`Accepter ${r.username}`} onClick={() => run(() => answerRequest(r.player, true))}>Accepter</button>
      </div>
      <Message result={result} />
    </li>
  );
}

function Sent({ request: r }: { request: FriendRequest }) {
  const { pending, result, run } = useAction();
  return (
    <li className="flex flex-wrap items-center gap-4 py-4">
      <Avatar value={r.avatar} size={40} />
      <div className="min-w-0 flex-1"><p className="truncate font-bold">{r.username}</p><p className="text-cendre">En attente de sa réponse</p></div>
      <button className="lien shrink-0 text-cendre" disabled={pending} aria-label={`Annuler la demande à ${r.username}`} onClick={() => run(() => cancelRequest(r.player))}>Annuler</button>
      <Message result={result} />
    </li>
  );
}

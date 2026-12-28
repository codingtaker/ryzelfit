"use client";

import { useActionState, useState, useTransition } from "react";
import { blockPlayer, deleteAccount, removeFriend, unblockPlayer, withdrawProof, type Result } from "@/app/actions";
import { Report } from "./report";
import { Message, Submit } from "./ui";

function useAction() {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<Result>({});
  const run = (action: () => Promise<Result>) => start(async () => setResult(await action()));
  return { pending, result, run };
}

export function FriendMenu({ id, name }: { id: string; name: string }) {
  const { pending, result, run } = useAction();
  const [open, setOpen] = useState(false);
  if (!open) return <button className="lien shrink-0 text-cendre" aria-label={`Retirer ou bloquer ${name}`} onClick={() => setOpen(true)}>Gérer</button>;
  return (
    <div className="grid basis-full gap-3 border-l-4 border-joint pl-4">
      <p><b>Retirer</b> met fin à votre alliance. Pour revenir, ce joueur devra t'envoyer une demande.</p>
      <p><b>Bloquer</b> empêche aussi tout nouveau lien entre vous et coupe l'accès à tes vidéos. Vos versus en cours s'annulent, tu quittes vos raids communs, et tes preuves qui attendaient son verdict sont à refaire. {name} n'est pas prévenu.</p>
      <Message result={result} />
      <div className="grid grid-cols-2 gap-3">
        <button className="btn btn-pierre" disabled={pending} onClick={() => run(() => removeFriend(id))}>Retirer</button>
        <button className="btn btn-braise" disabled={pending} onClick={() => run(() => blockPlayer(id))}>Bloquer</button>
      </div>
      <Report target={{ player: id }} name={name} />
      <button className="lien justify-self-start text-cendre" disabled={pending} onClick={() => setOpen(false)}>Fermer</button>
    </div>
  );
}

export function Unblock({ id, name }: { id: string; name: string }) {
  const { pending, result, run } = useAction();
  return <>
    <button className="lien shrink-0" disabled={pending} aria-label={`Débloquer ${name}`} onClick={() => run(() => unblockPlayer(id))}>Débloquer</button>
    <Message result={result} />
  </>;
}

export function WithdrawProof({ id, versus, waiting }: { id: string; versus: boolean; waiting: boolean }) {
  const { pending, result, run } = useAction();
  const [asked, setAsked] = useState(false);
  if (!asked) return <button className="lien text-cendre" onClick={() => setAsked(true)}>{waiting ? "Retirer la preuve" : "Effacer la vidéo"}</button>;
  return (
    <div className="mt-2 grid gap-3 border-l-4 border-joint pl-4">
      <p>{waiting ? "La vidéo sera effacée et ton allié ne la jugera pas. Elle compte comme un essai." : "La vidéo sera effacée pour de bon. Ton résultat et ton XP restent."}</p>
      <Message result={result} />
      <div className="grid grid-cols-2 gap-3">
        <button className="btn btn-pierre" disabled={pending} onClick={() => setAsked(false)}>Garder</button>
        <button className="btn btn-braise" disabled={pending} onClick={() => run(() => withdrawProof(id, versus))}>{pending ? "Un instant…" : waiting ? "Retirer" : "Effacer"}</button>
      </div>
    </div>
  );
}

export function DeleteAccount({ username }: { username: string }) {
  const [result, action] = useActionState(deleteAccount, {});
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  if (!open) return <button className="btn btn-pierre mt-3 w-full" onClick={() => setOpen(true)}>Effacer mon compte</button>;
  return (
    <form action={action} className="mt-3 grid gap-4 border-l-4 border-sang pl-4">
      <p><b>C'est définitif.</b> Personne ne pourra récupérer ton compte, pas même nous.</p>
      <label className="grid gap-2"><span>Écris ton pseudo, <b>{username}</b>, pour confirmer</span>
        <input className="champ" name="username" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" autoCapitalize="none" />
      </label>
      <Message result={result} />
      <Submit busy="Effacement en cours…">Effacer définitivement</Submit>
      <button type="button" className="lien justify-self-start text-cendre" onClick={() => setOpen(false)}>Garder mon compte</button>
    </form>
  );
}

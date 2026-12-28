"use client";

import { useState, useTransition } from "react";
import { reportPlayer, type Result } from "@/app/actions";
import { REPORT_REASONS } from "@/lib/game";
import { Message } from "./ui";

type Target = { player: string } | { proof: string; versus: boolean };

export function Report({ target, name }: { target: Target; name: string }) {
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<Result>({});
  const [pending, start] = useTransition();
  if (result.ok) return <Message result={result} />;
  if (!open) return <button type="button" className="lien justify-self-start text-cendre" onClick={() => setOpen(true)}>Signaler {"proof" in target ? "cette vidéo" : name}</button>;
  return (
    <form className="grid gap-3 border-l-4 border-joint pl-4" onSubmit={(e) => {
      e.preventDefault();
      const form = new FormData(e.currentTarget);
      start(async () => setResult(await reportPlayer(target, String(form.get("reason")), String(form.get("details")))));
    }}>
      <p>{name} n'en saura rien. {"proof" in target && "Nous gardons une copie de la vidéo pour l'examiner."}</p>
      <label className="grid gap-1">Motif
        <select className="champ" name="reason" required defaultValue="">
          <option value="" disabled>Choisis un motif</option>
          {REPORT_REASONS.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
        </select>
      </label>
      <label className="grid gap-1">Précisions, si tu veux
        <textarea className="champ" name="details" rows={3} maxLength={300} />
      </label>
      <Message result={result} />
      <div className="grid grid-cols-2 gap-3">
        <button type="button" className="btn btn-pierre" disabled={pending} onClick={() => setOpen(false)}>Annuler</button>
        <button className="btn btn-braise" disabled={pending}>{pending ? "Un instant…" : "Envoyer"}</button>
      </div>
    </form>
  );
}

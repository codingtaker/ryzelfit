"use client";

import { useState, useTransition } from "react";
import { setAvatar, type Result } from "@/app/actions";
import { AVATAR_COLORS, AVATAR_MARKS } from "@/lib/game";
import { Avatar } from "./avatar";
import { Message } from "./ui";

export function AvatarPicker({ value }: { value: string }) {
  const [open, setOpen] = useState(false);
  const [[mark, color], setChoice] = useState(value.split("-"));
  const [result, setResult] = useState<Result>({});
  const [pending, start] = useTransition();
  if (!open) return <button className="lien mt-3" onClick={() => setOpen(true)}>Changer mon emblème</button>;
  return (
    <form className="mt-5 grid gap-5" onSubmit={(e) => { e.preventDefault(); start(async () => {
      const r = await setAvatar(`${mark}-${color}`);
      setResult(r);
      if (!r.error) setOpen(false);
    }); }}>
      <fieldset>
        <legend className="mb-2 font-bold">Ton emblème</legend>
        <div className="grid grid-cols-4 gap-2">
          {AVATAR_MARKS.map((m) => (
            <label key={m.id} className="choix"><input type="radio" name="mark" checked={m.id === mark} onChange={() => setChoice([m.id, color])} aria-label={m.name} />
              <span className="grid place-items-center"><Avatar value={`${m.id}-${color}`} size={52} /></span></label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-2 font-bold">Sa couleur</legend>
        <div className="grid grid-cols-4 gap-2">
          {AVATAR_COLORS.map((c) => (
            <label key={c.id} className="choix"><input type="radio" name="color" checked={c.id === color} onChange={() => setChoice([mark, c.id])} />
              <span className="grid justify-items-center gap-1 px-1! text-base"><i className="h-5 w-5 rounded-full" style={{ background: c.value }} />{c.name}</span></label>
          ))}
        </div>
      </fieldset>
      <Message result={result} />
      <button className="btn btn-braise" disabled={pending}>{pending ? "Un instant…" : "Garder cet emblème"}</button>
      <button type="button" className="lien justify-self-start" onClick={() => { setChoice(value.split("-")); setResult({}); setOpen(false); }}>Annuler</button>
    </form>
  );
}

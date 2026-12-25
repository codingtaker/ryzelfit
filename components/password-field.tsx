"use client";

import { useId, useState } from "react";

type Props = { name: string; label: string; hint?: string; fresh?: boolean };

/** Mot de passe avec un œil pour l'afficher. `fresh` : un nouveau mot de passe, pas l'actuel. */
export function PasswordField({ name, label, hint, fresh }: Props) {
  const id = useId();
  const [shown, setShown] = useState(false);
  return (
    <div className="grid gap-1">
      <label htmlFor={id}>{label}</label>
      <div className="relative">
        <input id={id} className="champ w-full pr-14!" name={name} type={shown ? "text" : "password"} minLength={8} required
          autoComplete={fresh ? "new-password" : "current-password"} autoCapitalize="none" spellCheck={false}
          aria-describedby={hint ? `${id}-aide` : undefined} />
        <button type="button" onClick={() => setShown(!shown)} aria-label={shown ? "Masquer le mot de passe" : "Afficher le mot de passe"}
          className="absolute inset-y-0 right-0 grid w-14 place-items-center text-cendre">
          <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M2 12c2.500-4.500 6-7 10-7s7.500 2.500 10 7c-2.500 4.500-6 7-10 7s-7.500-2.500-10-7z" /><circle cx="12" cy="12" r="3" />
            {shown && <path d="M4 4l16 16" />}
          </svg>
        </button>
      </div>
      {hint && <span id={`${id}-aide`} className="text-base text-cendre">{hint}</span>}
    </div>
  );
}

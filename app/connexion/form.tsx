"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Message } from "@/components/ui";
import { supabaseBrowser } from "@/lib/supabase/client";
import type { Result } from "@/app/actions";

type Mode = "connexion" | "inscription" | "oubli";
const LABEL: Record<Mode, string> = { connexion: "Se connecter", inscription: "Créer mon compte", oubli: "Recevoir le lien" };

function explain(code?: string) {
  switch (code) {
    case "invalid_credentials": return "E-mail ou mot de passe incorrect.";
    case "email_not_confirmed": return "Confirme d'abord ton adresse avec le lien reçu par e-mail.";
    case "user_already_exists": return "Un compte existe déjà avec cet e-mail. Connecte-toi.";
    case "weak_password": return "Ce mot de passe est trop faible. Choisis-en un plus long.";
    case "over_email_send_rate_limit": case "over_request_rate_limit": return "Trop d'essais. Attends quelques minutes.";
    default: return "La connexion n'a pas abouti. Vérifie ton réseau et réessaie.";
  }
}

export function LoginForm({ next, linkError }: { next: string; linkError: boolean }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("connexion");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result>(linkError ? { error: "Ce lien a expiré ou a été ouvert dans un autre navigateur. Recommence." } : {});

  const back = (to: string) => `${location.origin}/auth/callback?next=${encodeURIComponent(to)}`;
  const change = (m: Mode) => { setMode(m); setResult({}); };

  async function google() {
    setBusy(true);
    const { error } = await supabaseBrowser().auth.signInWithOAuth({ provider: "google", options: { redirectTo: back(next) } });
    if (error) { setResult({ error: explain(error.code) }); setBusy(false); }
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email")).trim();
    const password = String(form.get("password") ?? "");
    const auth = supabaseBrowser().auth;
    setBusy(true);
    setResult({});
    if (mode === "oubli") {
      const { error } = await auth.resetPasswordForEmail(email, { redirectTo: back("/mot-de-passe") });
      setResult(error ? { error: explain(error.code) } : { ok: "Si un compte existe, le lien vient de partir. Ouvre-le sur ce téléphone." });
    } else if (mode === "inscription") {
      const { data, error } = await auth.signUp({ email, password, options: { emailRedirectTo: back(next) } });
      if (error) setResult({ error: explain(error.code) });
      else if (data.session) { router.push(next); router.refresh(); return; }
      else setResult({ ok: "Compte créé. Ouvre le lien reçu par e-mail sur ce téléphone." });
    } else {
      const { error } = await auth.signInWithPassword({ email, password });
      if (!error) { router.push(next); router.refresh(); return; }
      setResult({ error: explain(error.code) });
    }
    setBusy(false);
  }

  return (
    <div className="grid gap-5">
      <button className="btn btn-pierre" onClick={google} disabled={busy}>Continuer avec Google</button>
      <form onSubmit={submit} className="grid gap-4">
        <label className="grid gap-1">E-mail
          <input className="champ" name="email" type="email" autoComplete="email" required />
        </label>
        {mode !== "oubli" && (
          <label className="grid gap-1">Mot de passe
            <input className="champ" name="password" type="password" minLength={8} required
              autoComplete={mode === "inscription" ? "new-password" : "current-password"} />
            {mode === "inscription" && <span className="text-base text-cendre">8 caractères au minimum</span>}
          </label>
        )}
        <Message result={result} />
        <button className="btn btn-braise" disabled={busy}>{busy ? "Un instant…" : LABEL[mode]}</button>
      </form>
      <div className="flex flex-wrap justify-between gap-x-6">
        {mode === "connexion" ? <>
          <button className="lien" onClick={() => change("inscription")}>Créer un compte</button>
          <button className="lien" onClick={() => change("oubli")}>Mot de passe oublié</button>
        </> : <button className="lien" onClick={() => change("connexion")}>J'ai déjà un compte</button>}
      </div>
    </div>
  );
}

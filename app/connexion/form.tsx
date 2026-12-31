"use client";

import { useRouter } from "next/navigation";
import { Fragment, useEffect, useState } from "react";
import { PasswordField } from "@/components/password-field";
import { Message } from "@/components/ui";
import { supabaseBrowser } from "@/lib/supabase/client";
import type { Result } from "@/app/actions";
import { VerifyEmail } from "./verify";

type Mode = "connexion" | "inscription" | "oubli";
const LABEL: Record<Mode, string> = { connexion: "Se connecter", inscription: "Créer mon compte", oubli: "Recevoir le lien" };
const TITLE: Record<Mode, { title: string; hint: string }> = {
  connexion: { title: "Content de te revoir", hint: "Connecte-toi pour retrouver tes quêtes." },
  inscription: { title: "Crée ton compte", hint: "C'est ta première fois ici ? Choisis un e-mail et un mot de passe." },
  oubli: { title: "Mot de passe oublié", hint: "Donne ton e-mail, on t'envoie un lien pour en choisir un nouveau." },
};

const LINK_ERROR = {
  lien: "Ce lien a expiré, a déjà servi ou a été ouvert dans un autre navigateur. Recommence.",
  confirmation: "Ce lien a expiré ou a déjà servi. Connecte-toi : si ton adresse n'est pas encore confirmée, tu pourras demander un nouvel e-mail.",
};

function explain(code?: string) {
  switch (code) {
    case "invalid_credentials": return "E-mail ou mot de passe incorrect.";
    case "user_already_exists": return "Un compte existe déjà avec cet e-mail. Connecte-toi.";
    case "weak_password": return "Ce mot de passe est trop faible. Choisis-en un plus long.";
    case "over_email_send_rate_limit": case "over_request_rate_limit": return "Trop d'essais. Attends quelques minutes.";
    default: return "La connexion n'a pas abouti. Vérifie ton réseau et réessaie.";
  }
}

export function LoginForm({ next, linkError, fresh }: { next: string; fresh?: boolean; linkError: keyof typeof LINK_ERROR | null }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>(fresh ? "inscription" : "connexion");
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState("");
  const [verify, setVerify] = useState<{ justSent: boolean } | null>(null);
  const [result, setResult] = useState<Result>(linkError ? { error: LINK_ERROR[linkError] } : {});

  // La connexion a pu aboutir dans une autre fenêtre de l'application : le serveur mène alors à la suite.
  useEffect(() => {
    const check = async () => {
      if (document.visibilityState !== "visible") return;
      const { data } = await supabaseBrowser().auth.getSession();
      if (data.session) router.refresh();
    };
    const timers = [1000, 4000].map((ms) => setTimeout(check, ms));
    document.addEventListener("visibilitychange", check);
    return () => { timers.forEach(clearTimeout); document.removeEventListener("visibilitychange", check); };
  }, [router]);

  // Retour arrière depuis Google : la page revient telle quelle, bouton bloqué compris.
  useEffect(() => {
    const release = (e: PageTransitionEvent) => { if (e.persisted) setBusy(false); };
    window.addEventListener("pageshow", release);
    return () => window.removeEventListener("pageshow", release);
  }, []);

  const back = (to: string) => `${location.origin}/auth/callback?next=${encodeURIComponent(to)}`;
  const change = (m: Mode) => { setMode(m); setResult({}); setVerify(null); };

  async function resend(): Promise<Result> {
    const { error } = await supabaseBrowser().auth.resend({ type: "signup", email, options: { emailRedirectTo: back(next) } });
    return error ? { error: explain(error.code) } : { ok: "Un nouvel e-mail vient de partir." };
  }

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
    if (mode === "inscription" && password !== form.get("confirmation")) {
      return setResult({ error: "Les deux mots de passe ne sont pas identiques." });
    }
    const auth = supabaseBrowser().auth;
    setEmail(email);
    setBusy(true);
    setResult({});
    if (mode === "oubli") {
      const { error } = await auth.resetPasswordForEmail(email, { redirectTo: back("/mot-de-passe") });
      setResult(error ? { error: explain(error.code) } : { ok: "Si un compte existe, le lien vient de partir. Ouvre-le sur ce téléphone." });
    } else if (mode === "inscription") {
      const { data, error } = await auth.signUp({ email, password, options: { emailRedirectTo: back(next) } });
      if (error) setResult({ error: explain(error.code) });
      else if (data.session) { router.push(next); router.refresh(); return; }
      else setVerify({ justSent: true });
    } else {
      const { error } = await auth.signInWithPassword({ email, password });
      if (!error) { router.push(next); router.refresh(); return; }
      if (error.code === "email_not_confirmed") setVerify({ justSent: false });
      else setResult({ error: explain(error.code) });
    }
    setBusy(false);
  }

  if (verify) {
    return <VerifyEmail email={email} justSent={verify.justSent} resend={resend} onChange={() => change("inscription")} onLogin={() => change("connexion")} />;
  }

  return (
    <div className="grid gap-5">
      <div className="grid grid-cols-2" role="group" aria-label="Se connecter ou créer un compte">
        {([["connexion", "Se connecter"], ["inscription", "Créer un compte"]] as const).map(([m, label]) => {
          const active = mode === m || (mode === "oubli" && m === "connexion");
          return (
            <button key={m} type="button" aria-pressed={active} disabled={busy} onClick={() => change(m)}
              className={`min-h-14 border-b-4 text-xl ${active ? "border-braise font-bold" : "border-joint text-cendre"}`}>{label}</button>
          );
        })}
      </div>
      <div>
        <h2 className="text-3xl">{TITLE[mode].title}</h2>
        <p className="mt-1 text-cendre">{TITLE[mode].hint}</p>
      </div>
      <form onSubmit={submit} className="grid gap-4">
        <label className="grid gap-1">E-mail
          <input className="champ" name="email" type="email" autoComplete="email" defaultValue={email} required />
        </label>
        {/* La clé vide les champs quand on change de formulaire. */}
        {mode === "connexion" && <PasswordField key="connexion" name="password" label="Mot de passe" />}
        {mode === "inscription" && <Fragment key="inscription">
          <PasswordField name="password" label="Choisis un mot de passe" hint="8 caractères au minimum" fresh />
          <PasswordField name="confirmation" label="Confirme le mot de passe" fresh />
        </Fragment>}
        <Message result={result} />
        <button className="btn btn-braise" disabled={busy}>{busy ? "Un instant…" : LABEL[mode]}</button>
      </form>
      {mode === "connexion" && <button className="lien justify-self-start" onClick={() => change("oubli")}>Mot de passe oublié</button>}
      {mode === "oubli" && <button className="lien justify-self-start" onClick={() => change("connexion")}>Revenir à la connexion</button>}
      {mode !== "oubli" && <button className="btn btn-pierre" onClick={google} disabled={busy}>{mode === "inscription" ? "S'inscrire avec Google" : "Se connecter avec Google"}</button>}
    </div>
  );
}

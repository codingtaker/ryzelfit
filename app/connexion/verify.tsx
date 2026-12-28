"use client";

import { useEffect, useRef, useState } from "react";
import { Message } from "@/components/ui";
import type { Result } from "@/app/actions";

const WAIT = 60; // Supabase refuse deux envois à la même adresse en moins d'une minute.

/** Après l'inscription, ou quand on se connecte sans avoir confirmé son adresse. */
export function VerifyEmail({ email, justSent, resend, onChange, onLogin }: {
  email: string; justSent: boolean; resend: () => Promise<Result>; onChange: () => void; onLogin: () => void;
}) {
  const title = useRef<HTMLHeadingElement>(null);
  const [until, setUntil] = useState(() => (justSent ? Date.now() + WAIT * 1000 : 0));
  const [left, setLeft] = useState(justSent ? WAIT : 0);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result>({});

  // Le titre prend le focus : il est lu à voix haute et reste visible sur un petit écran.
  useEffect(() => { title.current?.focus(); title.current?.scrollIntoView({ block: "start" }); }, []);

  // On compare à l'heure : le décompte reste juste après un passage par la boîte mail.
  useEffect(() => {
    const tick = () => setLeft(Math.max(0, Math.ceil((until - Date.now()) / 1000)));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [until]);

  async function send() {
    setBusy(true);
    setResult({});
    const answer = await resend();
    setResult(answer);
    if (answer.ok) setUntil(Date.now() + WAIT * 1000);
    setBusy(false);
  }

  return (
    <section className="grid gap-5" aria-labelledby="verifie">
      <div className="grid gap-3">
        <h2 id="verifie" ref={title} tabIndex={-1} className="scroll-mt-6 text-4xl outline-none">Vérifie tes e-mails</h2>
        <p>{justSent ? "On t'a envoyé un lien de confirmation à :" : "Tu dois d'abord confirmer cette adresse :"}</p>
        <p className="border-l-4 border-braise pl-3 text-xl font-bold [overflow-wrap:anywhere]">{email}</p>
        <p>{justSent ? "Ouvre-le pour activer ton compte et commencer à jouer." : "Ouvre le lien reçu à l'inscription, ou demande un nouvel e-mail."}</p>
        <p className="text-cendre">Rien reçu ? Regarde dans les indésirables (spams). L'e-mail peut mettre quelques minutes à arriver.</p>
      </div>
      <Message result={result} />
      <button type="button" className="btn btn-braise" onClick={send} disabled={busy || left > 0}>
        {busy ? "Un instant…" : left > 0 ? `Renvoyer l'e-mail (${left} s)` : "Renvoyer l'e-mail"}
      </button>
      <button type="button" className="btn btn-pierre" onClick={onChange} disabled={busy}>Changer d'adresse</button>
      <p className="text-cendre">Adresse confirmée, ou déjà un compte ? <button type="button" className="lien" onClick={onLogin} disabled={busy}>Connecte-toi</button></p>
    </section>
  );
}

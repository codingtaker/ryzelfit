"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { PasswordField } from "@/components/password-field";
import { Message } from "@/components/ui";
import { supabaseBrowser } from "@/lib/supabase/client";

export default function Page() {
  const router = useRouter();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password"));
    if (password !== form.get("confirmation")) return setError("Les deux mots de passe ne sont pas identiques.");
    setError(undefined);
    setBusy(true);
    const { error } = await supabaseBrowser().auth.updateUser({ password });
    if (!error) return router.push("/");
    setBusy(false);
    setError(error.code === "same_password" ? "C'est déjà ton mot de passe actuel." : "Le mot de passe n'a pas été changé. Redemande un lien.");
  }
  return (
    <main className="mx-auto max-w-md px-6 pt-20">
      <form onSubmit={submit} className="grid gap-5">
        <h1 className="text-4xl">Nouveau mot de passe</h1>
        <PasswordField name="password" label="Choisis un mot de passe" hint="8 caractères au minimum" fresh />
        <PasswordField name="confirmation" label="Confirme le mot de passe" fresh />
        <Message result={{ error }} />
        <button className="btn btn-braise" disabled={busy}>Changer le mot de passe</button>
      </form>
    </main>
  );
}

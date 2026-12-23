"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Message } from "@/components/ui";
import { supabaseBrowser } from "@/lib/supabase/client";

export default function Page() {
  const router = useRouter();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const password = String(new FormData(event.currentTarget).get("password"));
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
        <label className="grid gap-1">Mot de passe, 8 caractères au minimum
          <input className="champ" name="password" type="password" minLength={8} autoComplete="new-password" required />
        </label>
        <Message result={{ error }} />
        <button className="btn btn-braise" disabled={busy}>Changer le mot de passe</button>
      </form>
    </main>
  );
}

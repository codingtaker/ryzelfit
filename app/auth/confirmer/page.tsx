import { confirmEmail } from "@/app/actions";
import { Logo } from "@/components/logo";
import { Submit } from "@/components/ui";
import { safeNext } from "@/lib/game";
import { AutoConfirm } from "./auto";

export const metadata = { referrer: "no-referrer" as const };

// Les messageries visitent les liens pour les analyser, et le lien ne sert qu'une fois. Rien n'est donc
// validé par la simple requête. L'inscription se confirme seule dans un vrai navigateur ; le mot de passe
// oublié garde son bouton, car un lien consommé d'avance y serait perdu.
export default async function Page({ searchParams }: { searchParams: Promise<{ token_hash?: string; type?: string; next?: string }> }) {
  const { token_hash, type, next } = await searchParams;
  const recovery = type === "recovery";
  return (
    <main className="mx-auto grid min-h-dvh max-w-md content-center gap-6 px-6">
      <Logo />
      <h1 className="text-4xl">{recovery ? "Choisis un nouveau mot de passe" : "Plus qu'une étape"}</h1>
      <p className="text-cendre">{recovery ? "Appuie sur le bouton pour continuer." : "Confirme ton adresse e-mail pour entrer dans RYZELFit."}</p>
      <form action={confirmEmail} className="grid">
        <input type="hidden" name="token_hash" value={token_hash ?? ""} />
        <input type="hidden" name="type" value={recovery ? "recovery" : "email"} />
        <input type="hidden" name="next" value={safeNext(next)} />
        {!recovery && token_hash && <AutoConfirm />}
        <Submit>{recovery ? "Continuer" : "Confirmer mon adresse"}</Submit>
      </form>
    </main>
  );
}

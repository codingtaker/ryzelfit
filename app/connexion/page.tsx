import Link from "next/link";
import { cookies } from "next/headers";
import { Intro } from "@/components/intro";
import { ForgetDevice } from "@/components/outbox";
import { Logo } from "@/components/logo";
import { INTRO_COOKIE, safeNext } from "@/lib/game";
import { LoginForm } from "./form";

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string; erreur?: string; compte?: string }> }) {
  const { next, erreur, compte } = await searchParams;
  // Première ouverture sur ce téléphone : on explique le jeu avant de demander un compte.
  const newcomer = !erreur && !compte && !(await cookies()).has(INTRO_COOKIE);
  const page = (
    <main className="mx-auto grid min-h-dvh max-w-md content-center gap-8 px-6 py-10">
      <header className="grid gap-4">
        <Logo />
        <h1 className="text-6xl">RYZELFit</h1>
        <p className="text-xl text-cendre">Un peu de sport chaque jour, avec un ami qui compte sur toi.</p>
      </header>
      {compte === "efface" && <p role="status" className="border-l-4 border-mousse pl-3">Ton compte et tes vidéos sont effacés. Merci d'avoir joué.</p>}
      {compte === "efface" && <ForgetDevice />}
      <LoginForm next={safeNext(next)} fresh={newcomer} linkError={erreur === "lien" || erreur === "confirmation" ? erreur : null} />
      <p className="text-cendre">En créant un compte, tu confirmes avoir 16 ans ou plus et tu acceptes les <Link className="lien" href="/conditions">conditions d'utilisation</Link> et la <Link className="lien" href="/politique">politique de confidentialité</Link>.</p>
    </main>
  );
  return newcomer ? <Intro last="Créer mon compte">{page}</Intro> : page;
}

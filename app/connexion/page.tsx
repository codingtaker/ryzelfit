import Link from "next/link";
import { ForgetDevice } from "@/components/outbox";
import { Logo } from "@/components/logo";
import { safeNext } from "@/lib/game";
import { LoginForm } from "./form";

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string; erreur?: string; compte?: string }> }) {
  const { next, erreur, compte } = await searchParams;
  return (
    <main className="mx-auto grid min-h-dvh max-w-md content-center gap-8 px-6 py-10">
      <header className="grid gap-4">
        <Logo />
        <h1 className="text-6xl">RYZELFit</h1>
        <p className="text-xl text-cendre">Relève-toi, progresse, passe au niveau supérieur. Chaque jour, tu te filmes et ton ami valide.</p>
      </header>
      {compte === "efface" && <p role="status" className="border-l-4 border-mousse pl-3">Ton compte et tes vidéos sont effacés. Merci d'avoir joué.</p>}
      {compte === "efface" && <ForgetDevice />}
      <LoginForm next={safeNext(next)} linkError={erreur === "lien" || erreur === "confirmation" ? erreur : null} />
      <p className="text-cendre">En créant un compte, tu confirmes avoir 16 ans ou plus et tu acceptes les <Link className="lien" href="/conditions">conditions d'utilisation</Link> et la <Link className="lien" href="/politique">politique de confidentialité</Link>.</p>
    </main>
  );
}

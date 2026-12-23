import { Logo } from "@/components/logo";
import { safeNext } from "@/lib/game";
import { LoginForm } from "./form";

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string; erreur?: string }> }) {
  const { next, erreur } = await searchParams;
  return (
    <main className="mx-auto grid min-h-dvh max-w-md content-center gap-8 px-6 py-10">
      <header className="grid gap-4">
        <Logo />
        <h1 className="text-6xl">RYZELFit</h1>
        <p className="text-xl text-cendre">Relève-toi, progresse, passe au niveau supérieur. Chaque jour, tu te filmes et ton ami valide.</p>
      </header>
      <LoginForm next={safeNext(next)} linkError={erreur === "lien"} />
    </main>
  );
}

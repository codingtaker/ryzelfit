import Link from "next/link";
import { Logo } from "@/components/logo";

/** Pages lisibles sans compte : le Play Store y renvoie. */
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto grid max-w-lg gap-6 px-6 py-10">
      <Link href="/" aria-label="Accueil de RYZELFit"><Logo /></Link>
      {children}
      <nav aria-label="Informations" className="mt-4 flex flex-wrap gap-x-6 gap-y-2 border-t border-joint pt-4">
        <Link className="lien" href="/politique">Confidentialité</Link>
        <Link className="lien" href="/conditions">Conditions</Link>
        <Link className="lien" href="/effacer-compte">Effacer mon compte</Link>
      </nav>
    </main>
  );
}

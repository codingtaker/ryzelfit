import type { Metadata } from "next";
import Link from "next/link";
import { Contact } from "@/components/contact";

export const metadata: Metadata = { title: "Conditions d'utilisation · RYZELFit" };

export default function Page() {
  return <>
    <h1 className="text-4xl">Conditions d'utilisation</h1>
    <p className="text-cendre">En vigueur depuis le 28 décembre 2026.</p>
    <section className="grid gap-2"><h2 className="text-2xl">Pour jouer</h2>
      <p>Il faut avoir 16 ans ou plus et utiliser un seul compte, le tien. L'application est gratuite.</p>
    </section>
    <section className="grid gap-2"><h2 className="text-2xl">Ce qui est interdit</h2>
      <ul className="grid list-disc gap-2 pl-5">
        <li>Les vidéos avec de la nudité, du contenu sexuel, de la violence ou un danger volontaire.</li>
        <li>Le harcèlement, les menaces, la haine et les pseudos insultants.</li>
        <li>Filmer quelqu'un sans son accord, ou montrer un enfant.</li>
        <li>Copier, enregistrer ou partager la vidéo d'un allié sans son accord.</li>
      </ul>
    </section>
    <section className="grid gap-2"><h2 className="text-2xl">Signaler et bloquer</h2>
      <p>Le bouton « Signaler » se trouve sous chaque vidéo reçue, et dans « Gérer » à côté de chaque allié. Tu peux aussi bloquer un joueur. Nous examinons les signalements, et nous pouvons effacer une vidéo ou fermer un compte qui ne respecte pas ces règles.</p>
    </section>
    <section className="grid gap-2"><h2 className="text-2xl">Ta santé d'abord</h2>
      <p>Les quêtes et le coach, dont une partie est préparée par une intelligence artificielle, ne remplacent pas l'avis d'un médecin. Demande-lui conseil avant de commencer si tu as un problème de santé, et arrête-toi en cas de douleur ou de malaise.</p>
    </section>
    <section className="grid gap-2"><h2 className="text-2xl">Tes vidéos</h2>
      <p>Elles restent à toi. Tu nous autorises seulement à les garder et à les montrer à l'allié que tu as choisi. Voir la <Link className="lien" href="/politique">politique de confidentialité</Link>.</p>
    </section>
    <section className="grid gap-2"><h2 className="text-2xl">Nous écrire</h2><p>Une question ? Écris à <Contact />.</p></section>
  </>;
}

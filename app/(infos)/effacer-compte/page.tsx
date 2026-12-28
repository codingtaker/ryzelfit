import type { Metadata } from "next";
import Link from "next/link";
import { Contact } from "@/components/contact";

export const metadata: Metadata = { title: "Effacer mon compte · RYZELFit" };

export default function Page() {
  return <>
    <h1 className="text-4xl">Effacer ton compte RYZELFit</h1>
    <section className="grid gap-2"><h2 className="text-2xl">Tout de suite, toi-même</h2>
      <ol className="grid list-decimal gap-2 pl-5">
        <li>Connecte-toi, dans l'application ou sur ce site.</li>
        <li>Ouvre <b>Profil</b>, puis <b>Vie privée</b>.</li>
        <li>Appuie sur « Effacer mon compte » et écris ton pseudo pour confirmer.</li>
      </ol>
      <Link className="btn btn-braise mt-2" href="/confidentialite">Ouvrir Vie privée</Link>
    </section>
    <section className="grid gap-2"><h2 className="text-2xl">Sans te connecter</h2>
      <p>Écris à <Contact /> depuis l'adresse e-mail de ton compte, avec l'objet « Effacer mon compte ». Nous le faisons sous trente jours.</p>
    </section>
    <section className="grid gap-2"><h2 className="text-2xl">Ce qui est effacé</h2>
      <p>Ton e-mail, ta fiche, tes vidéos, tes quêtes, ton XP, tes badges et tes alliances. C'est définitif.</p>
      <p>Si tu as été signalé, le motif et ton pseudo sont conservés, et la vidéo signalée l'est encore trente jours environ. Pour effacer une seule vidéo sans fermer ton compte, va dans <b>Profil</b>, « Tes dernières preuves ».</p>
    </section>
  </>;
}

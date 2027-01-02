import type { Metadata } from "next";
import Link from "next/link";
import { Contact } from "@/components/contact";

export const metadata: Metadata = { title: "Politique de confidentialité · RYZELFit" };

const Part = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="grid gap-2"><h2 className="text-2xl">{title}</h2>{children}</section>
);

export default function Page() {
  return <>
    <h1 className="text-4xl">Politique de confidentialité</h1>
    <p className="text-cendre">En vigueur depuis le 28 décembre 2026.</p>
    <p>RYZELFit te propose des quêtes de sport, que tu filmes et que tes alliés valident. Cette page dit quelles données l'application utilise, pourquoi, et comment les effacer. Il n'y a ni publicité, ni revente de données.</p>
    <Part title="Ce que nous enregistrons">
      <ul className="grid list-disc gap-2 pl-5">
        <li><b>Ton compte :</b> ton adresse e-mail et ton mot de passe chiffré. Si tu passes par Google, ton nom et ta photo Google nous sont aussi transmis, mais l'application ne les affiche pas.</li>
        <li><b>Ta fiche :</b> pseudo, emblème, niveau, objectif, matériel, jours d'entraînement, fuseau horaire, et les gênes physiques que tu choisis de signaler.</li>
        <li><b>Ton activité :</b> quêtes, résultats, XP, badges, alliés, défis et exercices que tu dis douloureux.</li>
        <li><b>Ton défi du mois :</b> si tu y participes, ton pseudo, ton emblème, ton XP du défi et ton étape sont visibles par tous les joueurs, même ceux que tu ne connais pas. Quitter le défi te retire du classement.</li>
        <li><b>Tes vidéos :</b> celles que tu filmes comme preuves, sans le son. La caméra ne s'ouvre que sur l'écran où tu te filmes.</li>
        <li><b>Tes notifications :</b> si tu les actives, l'identifiant technique qui permet de les envoyer à ton appareil.</li>
        <li><b>Tes signalements :</b> le motif, ton message et, le cas échéant, une copie de la vidéo signalée.</li>
      </ul>
    </Part>
    <Part title="Qui voit quoi">
      <p>Une vidéo n'est visible que par l'allié à qui tu l'envoies. Tes alliés voient ton pseudo, ton emblème, ton niveau, ton XP et l'avancée de tes quêtes. Ils ne voient ni ton e-mail, ni tes gênes physiques.</p>
      <p>Nous pouvons regarder une vidéo si elle est signalée, pour décider quoi faire.</p>
    </Part>
    <Part title="Les services que nous utilisons">
      <ul className="grid list-disc gap-2 pl-5">
        <li><b>Supabase</b> garde les comptes, les données de jeu et les vidéos. <b>Vercel</b> héberge le site.</li>
        <li><b>Google</b> sert à te connecter, si tu le choisis, et à envoyer nos e-mails.</li>
        <li><b>Rodium AI</b> prépare ton programme de la semaine. Il reçoit ton niveau, ton objectif, ton matériel, tes gênes signalées et tes résultats, sans ton pseudo, ton e-mail ni tes vidéos.</li>
        <li>Le service de notifications de ton navigateur ou de ton téléphone transmet les messages.</li>
      </ul>
      <p>Ces services peuvent traiter les données hors de ton pays.</p>
    </Part>
    <Part title="Combien de temps">
      <ul className="grid list-disc gap-2 pl-5">
        <li><b>Vidéos :</b> effacées automatiquement, au plus tard quatre jours après l'envoi. Tu peux les effacer avant.</li>
        <li><b>Vidéo signalée :</b> une copie est gardée environ trente jours, le temps de traiter le signalement.</li>
        <li><b>Le reste :</b> gardé tant que ton compte existe, puis effacé avec lui. Un signalement garde le pseudo de la personne visée.</li>
      </ul>
    </Part>
    <Part title="Tes droits">
      <p>Tu peux consulter et modifier ta fiche dans l'application, refuser les notifications, et <Link className="lien" href="/effacer-compte">effacer ton compte</Link> à tout moment. Pour obtenir une copie de tes données ou poser une question, écris à <Contact />.</p>
    </Part>
    <Part title="Âge minimum">
      <p>RYZELFit est réservé aux personnes de 16 ans et plus. Si tu penses qu'un enfant plus jeune l'utilise, écris-nous : nous effacerons son compte.</p>
    </Part>
    <Part title="Changements"><p>Si cette page change de façon importante, la date en haut est mise à jour et nous te prévenons dans l'application.</p></Part>
  </>;
}

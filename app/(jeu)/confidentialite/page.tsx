import Link from "next/link";
import { DeleteAccount, Unblock } from "@/components/privacy-actions";
import { requirePlayer } from "@/lib/player";

export default async function Page() {
  const { supabase, me } = await requirePlayer();
  const { data: blocks, error } = await supabase.from("blocks").select("blocked, username").order("created_at")
    .returns<{ blocked: string; username: string }[]>();
  if (error) throw new Error(error.message);
  return (
    <>
      <h1 className="text-4xl">Vie privée</h1>
      <section className="mt-6">
        <h2 className="text-2xl">Tes vidéos</h2>
        <p className="mt-2">Seul l'allié qui juge une vidéo peut la voir. Elle est effacée automatiquement, au plus tard quatre jours après l'envoi. Si elle est signalée, une copie est gardée trente jours pour l'examiner.</p>
        <p className="mt-2">Tu peux aussi l'effacer toi-même depuis <Link className="lien" href="/profil#preuves">tes dernières preuves</Link>.</p>
      </section>
      <section className="mt-8">
        <h2 className="text-2xl">Joueurs bloqués</h2>
        {blocks.length === 0 ? <p className="mt-2 text-cendre">Personne. Pour bloquer un allié, appuie sur « Gérer » à côté de son nom, dans <Link className="lien" href="/allies">Alliés</Link>.</p> : <>
          <ul className="mt-2 divide-y divide-joint">
            {blocks.map((b) => (
              <li key={b.blocked} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
                <b className="min-w-0 truncate text-xl">{b.username}</b><Unblock id={b.blocked} name={b.username} />
              </li>
            ))}
          </ul>
          <p className="mt-1 text-cendre">Débloquer ne refait pas de vous des alliés : il faudra une nouvelle invitation.</p>
        </>}
      </section>
      <section className="mt-8">
        <h2 className="text-2xl">Ton compte</h2>
        <p className="mt-2">L'effacer supprime ta fiche, tes vidéos, tes quêtes, ton XP et tes badges. Tes versus en cours s'annulent et tes alliés gardent leurs propres résultats.</p>
        <DeleteAccount username={me.username!} />
      </section>
      <p className="mt-8 flex flex-wrap gap-x-6 gap-y-2"><Link className="lien" href="/politique">Politique de confidentialité</Link><Link className="lien" href="/conditions">Conditions d'utilisation</Link></p>
    </>
  );
}

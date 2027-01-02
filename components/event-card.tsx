import Link from "next/link";
import { eventDate, type GameEvent } from "@/lib/game";

/** L'annonce du défi du mois, sur l'accueil et dans l'arène. */
export function EventCard({ event, over }: { event: GameEvent; over?: boolean }) {
  return (
    <section className="contrat mt-8 grid gap-2 p-5">
      <p className="font-bold text-laiton">{over ? "Défi terminé" : `Défi du mois, jusqu'au ${eventDate(event.ends_at, true)}`}</p>
      <h2 className="text-2xl">{event.title}</h2>
      <p>{over ? "Le classement final est là." : "Une progression étape par étape, et un classement ouvert à tous les joueurs, amis ou pas."}</p>
      <Link className="btn btn-pierre mt-1" href="/evenement">{over ? "Voir le classement" : "Voir le défi"}</Link>
    </section>
  );
}

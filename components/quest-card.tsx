import Link from "next/link";
import { goal, soloXp, type Quest } from "@/lib/game";
import { hasGuide } from "@/lib/guide";
import { DeleteQuest } from "./delete-quest";
import { PainButton } from "./coach-actions";
import { Seal } from "./sigils";
import { SoloDone } from "./solo-done";

export function QuestCard({ quest: q, canFilm, canSolo, from, note, votes }: { quest: Quest; canFilm: boolean; canSolo?: boolean; from?: string; note?: string; votes?: { judges: number; yes: number } }) {
  const own = q.source === "perso" || q.source === "ami" || q.source === "evenement";
  return (
    <article className="contrat p-4 pl-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="break-words text-2xl">{q.title}</h3>
          <p className="mt-1 text-xl">{goal(q)} <span className="ml-2 whitespace-nowrap font-bold text-laiton">+{canSolo || q.solo ? soloXp(q.xp) : q.xp} XP</span></p>
          {canSolo && <p className="text-cendre">+{q.xp} XP avec un allié</p>}
          {q.solo && <p className="text-cendre">Faite en solo</p>}
          {q.sets > 1 && !!q.rest_seconds && <p className="text-cendre">Repos entre les séries : {q.rest_seconds} s</p>}
          {note && <p className="font-bold text-laiton">{note}</p>}
          {from && <p className="text-cendre">Envoyée par {from}</p>}
        </div>
        <Seal status={q.status} />
      </div>
      {q.status === "refusee" && <p className="mt-2 text-sang">{canFilm ? "Preuve refusée. Il te reste un essai." : "Plus d'essai possible pour cette quête."}</p>}
      {q.status === "en_attente" && <p className="mt-2 text-cendre">{votes && votes.judges > 1
        ? `${votes.yes} allié${votes.yes > 1 ? "s" : ""} sur ${votes.judges} ${votes.yes > 1 ? "ont" : "a"} validé. Les autres ont 24 heures.` : "Ton ami a 24 heures pour regarder ta vidéo."}</p>}
      {q.instruction && (canFilm || canSolo) && <p className="mt-2 text-cendre">{q.instruction}</p>}
      {hasGuide(q.exercise_id) && q.status !== "validee" && <p className="mt-1"><Link className="lien inline-flex items-center" href={`/guide/${q.exercise_id}`}>Comment faire ?</Link></p>}
      {canSolo && <SoloDone id={q.id} goal={goal(q)} />}
      {(canFilm || (own && q.status === "a_faire")) && (
        <div className="mt-4 flex items-center gap-4">
          {canFilm && <Link className="btn btn-braise grow" href={`/filmer/${q.id}`}>Me filmer</Link>}
          {own && q.status === "a_faire" && <DeleteQuest id={q.id} />}
        </div>
      )}
      {q.source === "programme" && q.status === "a_faire" && q.exercise_id && <PainButton exercise={q.exercise_id} />}
    </article>
  );
}

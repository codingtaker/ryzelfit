import Link from "next/link";
import { FIRST_ALLY_XP } from "@/lib/game";

const Step = ({ done, children }: { done: boolean; children: React.ReactNode }) => (
  <li className="flex items-start gap-3">
    <svg viewBox="0 0 24 24" width="26" height="26" className="mt-0.5 shrink-0" role="img" aria-label={done ? "Fait" : "À faire"}>
      <circle cx="12" cy="12" r="10.5" fill={done ? "var(--color-mousse)" : "none"} stroke={done ? "none" : "var(--color-cendre)"} strokeWidth="2" />
      {done && <path d="M7 12.5l3.5 3.5L17 9" fill="none" stroke="var(--color-nuit)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />}
    </svg>
    <span className={done ? "text-cendre" : ""}>{children}</span>
  </li>
);

/** Tant que le joueur n'a pas d'allié : ses premiers pas, puis ce qu'un ami lui apporterait. */
export function FirstSteps({ played }: { played: boolean }) {
  return (
    <section className="mt-8 border-l-4 border-braise pl-4">
      <h2 className="text-2xl">{played ? "Passe au niveau supérieur à deux" : "Tes premiers pas"}</h2>
      <ul className="my-3 grid gap-3">
        <Step done>Créer ton personnage</Step>
        <Step done={played}>Finir une quête pour allumer ta flamme</Step>
        <Step done={false}>Inviter un ami : {FIRST_ALLY_XP} XP offerts, puis l'XP complète</Step>
      </ul>
      {played ? <Link className="btn btn-braise" href="/allies">Inviter un ami</Link>
        : <div className="flex flex-wrap items-center gap-x-5 gap-y-2"><a className="btn btn-braise" href="#programme">Voir ma première quête</a><Link className="lien inline-flex items-center" href="/allies">Inviter un ami</Link></div>}
    </section>
  );
}

import { markSeasonsSeen } from "@/app/actions";
import { days, nf, REGULAR_DAYS, seasonLeft, seasonName, type SeasonResult } from "@/lib/game";
import { Submit } from "./ui";

const METAL = ["var(--color-laiton)", "#c3ccd2", "#b9794a"];
const place = (n: number) => (n === 1 ? "1re place" : `${n}e place`);

/** Médaille : or, argent ou bronze sur le podium ; braise pour la régularité seule ; contour vide sinon. */
export function SeasonMedal({ result, stamp }: { result: SeasonResult; stamp?: boolean }) {
  const podium = result.place !== null && result.place <= 3 ? result.place : 0;
  const fill = podium ? METAL[podium - 1] : result.regular ? "var(--color-braise)" : "none";
  return (
    <svg viewBox="0 0 80 80" width="64" height="64" aria-hidden className={`shrink-0 ${stamp ? "coup" : ""}`}>
      <path d="M24 4h32l-9 26H33z" fill={fill === "none" ? "none" : "var(--color-joint)"} stroke="var(--color-joint)" strokeWidth="2.5" />
      <circle cx="40" cy="50" r="25" fill={fill} stroke={fill === "none" ? "var(--color-joint)" : result.regular ? "var(--color-braise)" : fill} strokeWidth="4" strokeDasharray={fill === "none" ? "5 5" : undefined} />
      <text x="40" y="60" textAnchor="middle" fontFamily="var(--font-titre)" fontWeight="800" fontSize="28"
        fill={podium ? "var(--color-nuit)" : fill === "none" ? "var(--color-joint)" : "#fff"}>{podium || (result.regular ? "R" : "")}</text>
    </svg>
  );
}

function Summary({ r }: { r: SeasonResult }) {
  return (
    <>
      <span className="block">{r.place ? `${place(r.place)} sur ${r.players}` : "Sans adversaire"}, {nf.format(r.xp)} XP</span>
      <span className="block text-cendre">{days(r.active_days)} actif{r.active_days > 1 ? "s" : ""}{r.regular && <b className="text-os">, badge de régularité</b>}</span>
    </>
  );
}

export function NewSeason({ results }: { results: SeasonResult[] }) {
  return (
    <section role="status" className="contrat mt-6 p-5">
      <h2 className="text-2xl">{results.length > 1 ? "Tes saisons terminées" : `Saison ${seasonName(results[0].month)} terminée`}</h2>
      <ul className="my-3 grid gap-3">
        {results.map((r) => (
          <li key={r.month} className="flex items-center gap-4"><SeasonMedal result={r} stamp />
            <span className="min-w-0">{results.length > 1 && <b className="block first-letter:uppercase">{seasonName(r.month, false)}</b>}<Summary r={r} /></span></li>
        ))}
      </ul>
      <p className="mb-3">Une nouvelle saison commence : tout le monde repart de zéro.</p>
      <form action={markSeasonsSeen} className="grid"><Submit className="btn-pierre">Ranger dans mon profil</Submit></form>
    </section>
  );
}

export function SeasonHistory({ results, mine }: { results: SeasonResult[]; mine?: { xp: number; active_days: number } }) {
  return (
    <section className="mt-8">
      <h2 className="text-2xl">Saisons</h2>
      {mine ? <p className="mt-2">Ce mois-ci : <b>{nf.format(mine.xp)} XP</b> et {days(mine.active_days)} actif{mine.active_days > 1 ? "s" : ""}. {regularity(mine.active_days)}</p>
        : <p className="mt-2 text-cendre">La première saison commence le 1er janvier. Le podium entre alliés et la régularité y gagnent un badge.</p>}
      {results.length > 0 && (
        <ul className="mt-3 divide-y divide-joint">
          {results.map((r) => (
            <li key={r.month} className="flex items-center gap-4 py-3"><SeasonMedal result={r} />
              <span className="min-w-0"><b className="block text-xl first-letter:uppercase">{seasonName(r.month, false)}</b><Summary r={r} /></span></li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function regularity(active: number) {
  if (active >= REGULAR_DAYS) return "Badge de régularité assuré.";
  // Hors d'atteinte ce mois-ci : inutile de le rappeler.
  if (REGULAR_DAYS - active > seasonLeft()) return "";
  return `Encore ${days(REGULAR_DAYS - active)} pour le badge de régularité.`;
}

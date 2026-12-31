"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { BADGES, FIRST_ALLY_XP, INTRO_COOKIE } from "@/lib/game";
import { GUIDES } from "@/lib/guide";
import { Avatar } from "./avatar";
import { BadgeMark } from "./badges";
import { Figure } from "./figure";
import { Flame, Logo } from "./logo";
import { RankSigil, Seal } from "./sigils";

const squat = GUIDES.squats.steps;
const Row = ({ mark, title, children }: { mark: React.ReactNode; title: string; children: React.ReactNode }) => (
  <li className="flex items-center gap-4">
    <span className="grid w-16 shrink-0 place-items-center" aria-hidden>{mark}</span>
    <span className="min-w-0"><b className="block text-xl leading-tight">{title}</b><span className="text-cendre">{children}</span></span>
  </li>
);

const SCREENS = [
  {
    title: "Du sport chaque jour, avec un ami",
    body: <>
      <div className="flex items-end justify-center gap-2" aria-hidden>
        <Figure pose={{ ...squat[0].pose, arrow: undefined }} label="" top={-172} className="w-36" />
        <Figure pose={{ ...squat[2].pose, arrow: undefined }} label="" top={-172} className="w-36 -scale-x-100" />
      </div>
      <p className="text-xl">Seul, on abandonne vite. Ici, un ami t'attend, et toi aussi tu l'attends.</p>
      <p className="text-cendre">RYZELFit vous propose de courts exercices à votre niveau, sans matériel si vous n'en avez pas.</p>
    </>,
  },
  {
    title: "Comment jouer",
    body: <ol className="grid gap-5">
      <Row mark={<Seal status="a_faire" />} title="Tu choisis une quête">Par exemple 3 × 10 squats, expliqués en images.</Row>
      <Row mark={<Seal status="en_attente" />} title="Tu te filmes">Deux minutes au maximum, visibles par les seuls alliés que tu choisis.</Row>
      <Row mark={<Seal status="validee" />} title="Ton ami valide">Il regarde et confirme. Toi, tu juges ses vidéos.</Row>
    </ol>,
  },
  {
    title: "Ce que tu gagnes",
    body: <ul className="grid gap-6">
      <Row mark={<Flame lit size={60} />} title="Une flamme">Elle grandit chaque jour où tu joues. Une seule quête suffit à la garder.</Row>
      <Row mark={<RankSigil xp={300} size={54} />} title="De l'XP et des rangs">Chaque quête te fait monter, du rang E jusqu'au rang S.</Row>
      <Row mark={<BadgeMark badge={BADGES.find((b) => b.id === "flamme_7")!} won />} title="Des badges et un coffre">Le premier badge tombe dès ta première quête. Cinq jours actifs ouvrent le coffre de la semaine.</Row>
    </ul>,
  },
  {
    title: "Commence seul, va plus loin à deux",
    body: <>
      <div className="flex justify-center gap-3" aria-hidden><Avatar value="flamme-braise" size={72} /><Avatar value="eclair-laiton" size={72} /></div>
      <dl className="grid gap-5">
        <div className="border-l-4 border-joint pl-4"><dt className="text-xl font-bold">En solo</dt>
          <dd className="text-cendre">Tes quêtes, ta flamme, et la moitié de l'XP. Aucune vidéo à envoyer.</dd></div>
        <div className="border-l-4 border-braise pl-4"><dt className="text-xl font-bold">Avec un allié</dt>
          <dd>Toute l'XP, des défis l'un contre l'autre, des boss à battre ensemble, et {FIRST_ALLY_XP} XP offerts à chacun pour le premier allié.</dd></div>
      </dl>
    </>,
  },
];

/** Présentation du jeu. Avec `children`, elle laisse la place à la page ; sinon elle mène à `exit`. */
export function Intro({ last, exit, children }: { last: string; exit?: string; children?: React.ReactNode }) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [over, setOver] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);
  const start = useRef<number | null>(null);

  // Le lecteur d'écran annonce le nouvel écran ; rien à faire au premier affichage.
  useEffect(() => { if (step) title.current?.focus(); scrollTo(0, 0); }, [step, over]);

  function finish() {
    document.cookie = `${INTRO_COOKIE}=1; path=/; max-age=31536000; samesite=lax`;
    if (exit) router.push(exit); else setOver(true);
  }
  const go = (to: number) => { if (to >= SCREENS.length) finish(); else if (to >= 0) setStep(to); };
  if (over) return children;

  const screen = SCREENS[step], end = step === SCREENS.length - 1;
  return (
    <main className="mx-auto flex min-h-dvh max-w-md touch-pan-y flex-col px-6 pt-5"
      onTouchStart={(e) => { start.current = e.touches[0].clientX; }}
      onTouchEnd={(e) => {
        const move = e.changedTouches[0].clientX - (start.current ?? e.changedTouches[0].clientX);
        // Un balayage ne termine jamais la présentation : seul le bouton le fait.
        if (Math.abs(move) > 60 && !(end && move < 0)) go(step + (move < 0 ? 1 : -1));
      }}>
      <header className="flex min-h-12 items-center justify-between">
        <span className="flex items-center gap-2"><Logo height={40} /><b className="font-titre text-xl">RYZELFit</b></span>
        {!end && <button className="lien text-cendre" onClick={finish}>Passer</button>}
      </header>
      <section className="grid grow content-center gap-6 pb-4 pt-5" aria-label={`Écran ${step + 1} sur ${SCREENS.length}`}>
        <h1 ref={title} tabIndex={-1} className="text-4xl outline-none">{screen.title}</h1>
        {screen.body}
      </section>
      <footer className="sticky bottom-0 -mx-6 grid gap-4 bg-nuit px-6 pb-6 pt-3">
        <div className="flex gap-2" aria-hidden>
          {SCREENS.map((s, i) => <i key={s.title} className={`h-1.5 grow rounded-full ${i <= step ? "bg-laiton" : "bg-joint"}`} />)}
        </div>
        <div className="flex gap-3">
          {step > 0 && <button className="btn btn-pierre" onClick={() => go(step - 1)}>Retour</button>}
          <button className="btn btn-braise grow" onClick={() => go(step + 1)}>{end ? last : "Suivant"}</button>
        </div>
      </footer>
    </main>
  );
}

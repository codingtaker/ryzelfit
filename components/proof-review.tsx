"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { reviewProof, reviewVersusProof } from "@/app/actions";
import { UNITS, type Unit } from "@/lib/game";
import { Report } from "./report";
import { Seal } from "./sigils";
import { Message } from "./ui";

const REACTIONS = ["🔥", "💪", "👏", "😂"];
type Props = { id: string; url: string | null; name: string; title: string; goal?: string; versus?: boolean; unit: Unit; reported: number; gesture: string; judges?: number; yes?: number };

export function ProofReview({ id, url, name, title, goal, versus, unit, reported, gesture, judges = 1, yes = 0 }: Props) {
  const router = useRouter();
  const [reaction, setReaction] = useState<string | null>(null);
  const [verdict, setVerdict] = useState<"validee" | "refusee">();
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();

  const judge = (accept: boolean) => start(async () => {
    const r = await (versus ? reviewVersusProof : reviewProof)(id, accept, reaction);
    if (r.error) return setError(r.error);
    setVerdict(accept ? "validee" : "refusee");
    router.refresh();
  });

  return (
    <article className="contrat">
      <div className="relative">
        {url ? <video src={url} controls playsInline preload="metadata" className="max-h-[55dvh] w-full bg-black" />
          : <p className="p-5 text-sang">La vidéo ne se charge pas. Recharge la page.</p>}
        {verdict && <div className="absolute inset-0 grid place-items-center bg-nuit/70"><Seal status={verdict} stamp size={140} /></div>}
      </div>
      <div className="grid gap-3 p-5">
        <div>
          <h3 className="text-2xl">{name} : {title}</h3>
          <p>{goal && `Objectif : ${goal}. `}Total annoncé : <b>{reported} {UNITS[unit]}</b>.</p>
          {judges > 1 && <p>Envoyée à {judges} alliés{yes > 0 && <>, <b>{yes}</b> {yes > 1 ? "ont" : "a"} déjà validé</>}. Un seul refus suffit à la refuser.</p>}
          <p className="text-cendre">Geste à voir au début : {gesture.toLowerCase()}.</p>
        </div>
        <div className="flex gap-2" role="group" aria-label="Ajouter une réaction">
          {REACTIONS.map((r) => (
            <button key={r} aria-pressed={reaction === r} onClick={() => setReaction(reaction === r ? null : r)}
              className={`h-12 w-12 rounded border text-2xl ${reaction === r ? "border-laiton bg-nuit" : "border-joint"}`}>{r}</button>
          ))}
        </div>
        <Message result={{ error }} />
        <div className="grid grid-cols-[1fr_2fr] gap-3">
          <button className="btn btn-pierre" disabled={pending || !!verdict} onClick={() => judge(false)}>Refuser</button>
          <button className="btn btn-braise" disabled={pending || !!verdict} onClick={() => judge(true)}>Valider</button>
        </div>
        <Report target={{ proof: id, versus: !!versus }} name={name} />
      </div>
    </article>
  );
}

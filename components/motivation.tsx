"use client";

import { useState, useTransition } from "react";
import { nudgeFriend, openChest, wearRewards, type Result } from "@/app/actions";
import type { Reward } from "@/lib/game";
import { Avatar } from "./avatar";
import { Message } from "./ui";

export function NudgeButton({ id, name, sent }: { id: string; name: string; sent: boolean }) {
  const [result, setResult] = useState<Result>({});
  const [pending, start] = useTransition();
  if (sent || result.ok) return <p role="status" className="basis-full text-cendre">Coup de coude envoyé. À {name} de jouer.</p>;
  return (
    <div className="grid basis-full gap-2">
      <button className="btn btn-pierre" disabled={pending} onClick={() => start(async () => setResult(await nudgeFriend(id)))}>
        {pending ? "Un instant…" : "Donner un coup de coude"}
      </button>
      <Message result={result} />
    </div>
  );
}

export function Chest({ days, ready, opened, avatar }: { days: number; ready: boolean; opened: boolean; avatar: string }) {
  const [won, setWon] = useState<{ reward: Reward | null } | null>(null);
  const [result, setResult] = useState<Result>({});
  const [pending, start] = useTransition();
  const done = Math.min(days, 5);
  if (won) return (
    <section role="status" className="contrat mt-8 grid justify-items-center gap-2 p-5 text-center">
      {won.reward?.kind === "cadre" ? <span className="coup"><Avatar value={avatar} frame={won.reward.id} size={96} /></span> : <ChestMark open className="coup" />}
      <h2 className="text-2xl">{won.reward ? won.reward.name : "50 XP"}</h2>
      <p>{!won.reward ? "Tu as déjà tous les titres et tous les cadres." : won.reward.kind === "cadre" ? "Un cadre pour ton emblème. Mets-le depuis ton profil." : "Un titre à porter sous ton pseudo. Mets-le depuis ton profil."}</p>
      <button className="btn btn-pierre mt-2" onClick={() => setWon(null)}>Continuer</button>
    </section>
  );
  return (
    <section className="mt-8">
      <h2 className="text-2xl">Coffre de la semaine</h2>
      <div className="mt-3 flex items-center gap-4">
        <ChestMark open={opened && !ready} />
        <div className="min-w-0 flex-1">
          <div className="grid grid-cols-5 gap-1" aria-hidden>
            {Array.from({ length: 5 }, (_, i) => <i key={i} className={`h-2 rounded-full ${i < done ? "bg-laiton" : "bg-joint"}`} />)}
          </div>
          <p className="mt-2">{ready ? "Il est à toi." : opened ? "Déjà ouvert. Le prochain commence lundi."
            : `${done} jour${done > 1 ? "s" : ""} validé${done > 1 ? "s" : ""} sur 5. Un titre ou un cadre t'attend.`}</p>
        </div>
      </div>
      {ready && <button className="btn btn-braise mt-3 w-full" disabled={pending} onClick={() => start(async () => {
        const r = await openChest();
        if (r.error) setResult(r); else { setResult({}); setWon({ reward: r.reward ?? null }); }
      })}>{pending ? "Un instant…" : "Ouvrir le coffre"}</button>}
      <Message result={result} />
    </section>
  );
}

function ChestMark({ open, className = "" }: { open: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 64 56" width="64" height="56" aria-hidden className={`shrink-0 ${className}`} fill="var(--color-dalle)" stroke="var(--color-laiton)" strokeWidth="3" strokeLinejoin="round">
      <path d={open ? "M8 20L14 4h36l6 16z" : "M8 26c0-12 6-18 14-18h20c8 0 14 6 14 18z"} />
      <path d="M8 26h48v24H8z" /><path d="M28 26h8v9h-8z" fill="var(--color-laiton)" />
    </svg>
  );
}

export function RewardPicker({ rewards, title, frame }: { rewards: Reward[]; title: string | null; frame: string | null }) {
  const [value, setValue] = useState({ titre: title ?? "", cadre: frame ?? "" });
  const [result, setResult] = useState<Result>({});
  const [pending, start] = useTransition();
  const field = (kind: "titre" | "cadre", label: string) => {
    const mine = rewards.filter((r) => r.kind === kind);
    return !!mine.length && (
      <label className="grid gap-1">{label}
        <select className="champ" value={value[kind]} onChange={(e) => { setValue({ ...value, [kind]: e.target.value }); setResult({}); }}>
          <option value="">Aucun</option>
          {mine.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
        </select>
      </label>
    );
  };
  return (
    <form className="mt-3 grid gap-4" onSubmit={(e) => { e.preventDefault(); start(async () => setResult(await wearRewards(value.titre || null, value.cadre || null))); }}>
      {field("titre", "Titre")}
      {field("cadre", "Cadre")}
      <Message result={result} />
      <button className="btn btn-pierre" disabled={pending}>{pending ? "Un instant…" : "Porter"}</button>
    </form>
  );
}

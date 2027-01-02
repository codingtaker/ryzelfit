"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { createQuests } from "@/app/actions";
import { Message, Submit } from "@/components/ui";
import { groupOf, GROUPS } from "@/lib/gear";
import { LEVELS, UNITS, type Level, type Unit } from "@/lib/game";

const DAYS = [[1, "Lun"], [2, "Mar"], [3, "Mer"], [4, "Jeu"], [5, "Ven"], [6, "Sam"], [0, "Dim"]] as const;

export type Exercise = { id: string; name: string; unit: Unit; equipment: string; skill: boolean };
/** De quoi partir : des séries pour des répétitions, une seule durée pour des minutes. */
const START: Record<Unit, { sets: string; target: string }> = {
  reps: { sets: "3", target: "10" }, secondes: { sets: "3", target: "30" }, minutes: { sets: "1", target: "15" },
};

export function QuestForm({ today, level, players, exercises, initial }: { exercises: Exercise[]; initial?: Exercise; today: string; level: Level; players: { id: string; name: string }[] }) {
  const [result, action] = useActionState(createQuests, {});
  // Champs contrôlés : la saisie survit à un message d'erreur.
  const [f, setF] = useState({ exercise: initial?.id ?? "", title: "", unit: (initial?.unit ?? "reps") as string, ...START[initial?.unit ?? "reps"], date: today, weeks: "1", level: level as string });
  const [who, setWho] = useState([players[0].id]);
  const [days, setDays] = useState<number[]>([]);
  const bind = (key: keyof typeof f) => ({
    name: key, value: f[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [key]: e.target.value }),
  });
  const chosen = exercises.find((e) => e.id === f.exercise);
  const choose = (id: string) => {
    const unit = exercises.find((e) => e.id === id)?.unit;
    setF({ ...f, exercise: id, ...(unit && unit !== f.unit ? { unit, ...START[unit] } : {}) });
  };
  const toggle = <T,>(list: T[], x: T) => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x]);

  return (
    <form action={action} className="mt-6 grid gap-7">
      <div className="grid gap-1"><label className="grid gap-2"><span className="font-bold">Exercice</span>
        <select className="champ" name="exercise" value={f.exercise} onChange={(e) => choose(e.target.value)} required>
          <option value="" disabled>Choisis un exercice</option>
          {GROUPS.map(([gear, label]) => (
            <optgroup key={gear} label={label}>{exercises.filter((e) => groupOf(e) === gear).map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</optgroup>
          ))}
          <option value="autre">Autre exercice…</option>
        </select></label>
        {chosen && <Link className="lien inline-flex items-center justify-self-start" href={`/guide/${chosen.id}`}>Comment faire ?</Link>}
      </div>
      {f.exercise === "autre" && <label className="grid gap-2"><span className="font-bold">Nom de l'exercice</span>
        <input className="champ" {...bind("title")} placeholder="Corde à sauter" minLength={2} maxLength={60} required />
      </label>}
      <div className="grid grid-cols-[1fr_1fr_2fr] gap-3">
        <label className="grid gap-2"><span className="font-bold">Séries</span><input className="champ" {...bind("sets")} type="number" inputMode="numeric" min={1} max={10} required /></label>
        <label className="grid gap-2"><span className="font-bold">Par série</span><input className="champ" {...bind("target")} type="number" inputMode="numeric" min={1} max={500} required /></label>
        <label className="grid gap-2"><span className="font-bold">Unité</span>
          {chosen ? <><input type="hidden" name="unit" value={chosen.unit} /><span className="champ flex items-center text-cendre">{UNITS[chosen.unit]}</span></>
            : <select className="champ" {...bind("unit")}>{Object.entries(UNITS).map(([id, l]) => <option key={id} value={id}>{l}</option>)}</select>}
        </label>
      </div>
      <fieldset><legend className="mb-2 font-bold">Pour qui</legend>
        <div className="grid grid-cols-2 gap-2">
          {players.map((p) => (
            <label key={p.id} className="choix"><input type="checkbox" name="for" value={p.id} checked={who.includes(p.id)} onChange={() => setWho(toggle(who, p.id))} /><span className="truncate">{p.name}</span></label>
          ))}
        </div>
        {players.length > 2 && <button type="button" className="btn btn-pierre mt-2 w-full" onClick={() => setWho(who.length === players.length ? [players[0].id] : players.map((p) => p.id))}>
          {who.length === players.length ? "Moi seulement" : "Moi et tous mes alliés"}</button>}
      </fieldset>
      <fieldset><legend className="mb-2 font-bold">Difficulté</legend>
        <div className="grid grid-cols-3 gap-2">
          {LEVELS.map((l) => (
            <label key={l.id} className="choix"><input type="radio" {...bind("level")} value={l.id} checked={f.level === l.id} />
              <span className="px-2! text-center text-base">{l.name}<b className="block text-laiton">+{l.xp} XP</b></span></label>
          ))}
        </div>
      </fieldset>
      <label className="grid gap-2"><span className="font-bold">{days.length ? "À partir du" : "Date"}</span><input className="champ" {...bind("date")} type="date" min={today} required /></label>
      <fieldset><legend className="mb-2 font-bold">Répéter certains jours (facultatif)</legend>
        <div className="grid grid-cols-7 gap-1.5">
          {DAYS.map(([n, l]) => (
            <label key={n} className="choix"><input type="checkbox" name="weekday" value={n} checked={days.includes(n)} onChange={() => setDays(toggle(days, n))} /><span className="px-0! text-center text-base">{l}</span></label>
          ))}
        </div>
        {days.length > 0 && (
          <label className="mt-3 grid gap-2">Pendant
            <select className="champ" {...bind("weeks")}><option value="1">1 semaine</option><option value="2">2 semaines</option><option value="3">3 semaines</option><option value="4">4 semaines</option></select>
          </label>
        )}
      </fieldset>
      <Message result={result} />
      <Submit>Créer la quête</Submit>
    </form>
  );
}

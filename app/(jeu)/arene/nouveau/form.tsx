"use client";

import { useActionState, useState } from "react";
import { proposeVersus } from "@/app/actions";
import { Message, Submit } from "@/components/ui";
import { days, UNITS, VERSUS_DAYS, VERSUS_MODES, versusGoal, type Level, type Unit } from "@/lib/game";

type Props = {
  level: Level;
  friends: { id: string; name: string; level: Level }[];
  exercises: { id: string; name: string; unit: Unit; daily: Record<Level, number> }[];
};

export function VersusForm({ level, friends, exercises }: Props) {
  const [result, action] = useActionState(proposeVersus, {});
  // Champs contrôlés : la saisie survit à un message d'erreur.
  const [f, setF] = useState({
    opponent: friends[0].id, exercise: exercises.find((e) => e.id === "pompes")?.id ?? exercises[0].id,
    mode: "equitable", days: "3", stake: "",
  });
  const bind = (key: keyof typeof f) => ({
    name: key, value: f[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [key]: e.target.value }),
  });
  const rival = friends.find((x) => x.id === f.opponent)!;
  const exercise = exercises.find((x) => x.id === f.exercise)!;
  const goalOf = (l: Level) => versusGoal(exercise.daily[l], Number(f.days));

  return (
    <form action={action} className="mt-6 grid gap-7">
      <label className="grid gap-2"><span className="font-bold">Adversaire</span>
        <select className="champ" {...bind("opponent")}>{friends.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
      </label>
      <label className="grid gap-2"><span className="font-bold">Exercice</span>
        <select className="champ" {...bind("exercise")}>{exercises.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
      </label>
      <fieldset><legend className="mb-2 font-bold">Durée</legend>
        <div className="grid grid-cols-3 gap-2">
          {VERSUS_DAYS.map((n) => (
            <label key={n} className="choix"><input type="radio" {...bind("days")} value={n} checked={f.days === String(n)} /><span className="px-2! text-center">{days(n)}</span></label>
          ))}
        </div>
      </fieldset>
      <fieldset><legend className="mb-2 font-bold">Mode</legend>
        <div className="grid gap-2">
          {VERSUS_MODES.map((m) => (
            <label key={m.id} className="choix"><input type="radio" {...bind("mode")} value={m.id} checked={f.mode === m.id} />
              <span><b className="block">{m.name}</b><span className="text-cendre">{m.hint}</span></span></label>
          ))}
        </div>
        {f.mode === "equitable" && (
          <p className="mt-3 border-l-4 border-laiton pl-3">Objectifs sur {days(Number(f.days))} : <b>{goalOf(level)} {UNITS[exercise.unit]}</b> pour toi, <b>{goalOf(rival.level)}</b> pour {rival.name}.</p>
        )}
      </fieldset>
      <label className="grid gap-2"><span className="font-bold">Gage du perdant (facultatif)</span>
        <input className="champ" {...bind("stake")} maxLength={120} placeholder="Payer les jus de fruits" />
      </label>
      <p className="text-cendre">Ton adversaire juge tes vidéos, et tu juges les siennes. Le chrono part quand il accepte.</p>
      <Message result={result} />
      <Submit>Envoyer le défi</Submit>
    </form>
  );
}

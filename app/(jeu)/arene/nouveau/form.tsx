"use client";

import { useActionState, useState } from "react";
import { proposeVersus } from "@/app/actions";
import { Message, Submit } from "@/components/ui";
import { days, UNITS, VERSUS_DAYS, VERSUS_MODES, versusGoal, versusMax, type Level, type Unit } from "@/lib/game";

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
  // Vide tant que le joueur n'a rien changé : la suggestion suit alors l'exercice, la durée et l'adversaire.
  const [goal, setGoal] = useState<string>();
  const [rivalGoal, setRivalGoal] = useState<string>();
  const [same, setSame] = useState(true);
  const bind = (key: keyof typeof f) => ({
    name: key, value: f[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
      setF({ ...f, [key]: e.target.value });
      if (key === "exercise" || key === "days") { setGoal(undefined); setRivalGoal(undefined); }
    },
  });
  const rival = friends.find((x) => x.id === f.opponent)!;
  const exercise = exercises.find((x) => x.id === f.exercise)!;
  const goalOf = (l: Level) => versusGoal(exercise.daily[l], Number(f.days));
  const [forMe, forRival] = [goalOf(level), goalOf(rival.level)];
  // À égalité, on propose le plus petit des deux : il est à la portée de chacun.
  const mine = goal ?? String(same ? Math.min(forMe, forRival) : forMe);
  const theirs = same ? mine : rivalGoal ?? String(forRival);
  const limits = { className: "champ", type: "number", inputMode: "numeric", min: 1, max: versusMax(exercise.unit, Number(f.days)), required: true } as const;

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
          <div className="mt-4 grid gap-3 border-l-4 border-laiton pl-3">
            <p className="font-bold">Objectif sur {days(Number(f.days))}, en {UNITS[exercise.unit]}</p>
            <div className="grid grid-cols-2 gap-2">
              {([[true, "Le même"], [false, "Un chacun"]] as const).map(([value, label]) => (
                <label key={label} className="choix"><input type="radio" checked={same === value} onChange={() => { setSame(value); setGoal(undefined); setRivalGoal(undefined); }} /><span className="px-2! text-center">{label}</span></label>
              ))}
            </div>
            <div className={`grid items-end gap-3 ${same ? "" : "grid-cols-2"}`}>
              <label className="grid min-w-0 gap-2"><span className="truncate">{same ? "Pour vous deux" : "Pour toi"}</span>
                <input {...limits} name="goal" value={mine} onChange={(e) => setGoal(e.target.value)} /></label>
              {same ? <input type="hidden" name="rivalGoal" value={theirs} />
                : <label className="grid min-w-0 gap-2"><span className="truncate">Pour {rival.name}</span>
                    <input {...limits} name="rivalGoal" value={theirs} onChange={(e) => setRivalGoal(e.target.value)} /></label>}
            </div>
            <p className="text-cendre">Conseil selon vos niveaux : {forMe} pour toi, {forRival} pour {rival.name}.</p>
          </div>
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

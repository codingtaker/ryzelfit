"use client";

import { startTransition, useActionState, useEffect, useState } from "react";
import { completeOnboarding } from "@/app/actions";
import { Message } from "@/components/ui";
import { LEVELS } from "@/lib/game";

type Props = {
  next: string;
  profile: { username: string | null; level: string } | null;
  fitness: { objective: string; equipment: string; days_per_week: number; discomfort: string | null } | null;
};
const OBJECTIVES = [["forme", "Être en forme"], ["force", "Gagner en force"], ["endurance", "Tenir plus longtemps"], ["poids", "Perdre du poids"]];
const EQUIPMENT = [["aucun", "Aucun"], ["elastiques", "Élastiques"], ["halteres", "Haltères"], ["salle", "Salle de sport"]];

function Choices({ name, options, value }: { name: string; options: string[][]; value: string }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {options.map(([id, label]) => (
        <label key={id} className="choix"><input type="radio" name={name} value={id} defaultChecked={id === value} required /><span>{label}</span></label>
      ))}
    </div>
  );
}

export function OnboardingForm({ next, profile, fitness }: Props) {
  const [result, action, pending] = useActionState(completeOnboarding, {});
  const [timezone, setTimezone] = useState("Africa/Lome");
  const [username, setUsername] = useState(profile?.username ?? "");
  useEffect(() => setTimezone(Intl.DateTimeFormat().resolvedOptions().timeZone || "Africa/Lome"), []);

  // onSubmit plutôt que action : React viderait les réponses après une erreur.
  return (
    <form className="mt-8 grid gap-8"
      onSubmit={(e) => { e.preventDefault(); const data = new FormData(e.currentTarget); startTransition(() => action(data)); }}>
      <input type="hidden" name="next" value={next} />
      <input type="hidden" name="timezone" value={timezone} />
      <label className="grid gap-2"><span className="font-bold">Ton pseudo</span>
        <input className="champ" name="username" value={username} onChange={(e) => setUsername(e.target.value)} minLength={2} maxLength={20} autoComplete="nickname" required />
      </label>
      <fieldset className="grid gap-2">
        <legend className="mb-2 font-bold">Ton niveau</legend>
        {LEVELS.map((l) => (
          <label key={l.id} className="choix">
            <input type="radio" name="level" value={l.id} defaultChecked={l.id === (profile?.level ?? "debutant")} />
            <span className="flex justify-between gap-4"><b>{l.name}</b><span className="text-cendre">{l.hint}</span></span>
          </label>
        ))}
      </fieldset>
      <fieldset><legend className="mb-2 font-bold">Ton objectif</legend><Choices name="objective" options={OBJECTIVES} value={fitness?.objective ?? "forme"} /></fieldset>
      <fieldset><legend className="mb-2 font-bold">Ton matériel</legend><Choices name="equipment" options={EQUIPMENT} value={fitness?.equipment ?? "aucun"} /></fieldset>
      <label className="grid gap-2"><span className="font-bold">Jours de sport par semaine</span>
        <select className="champ" name="days" defaultValue={fitness?.days_per_week ?? 5}>
          {[2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n} jours</option>)}
        </select>
      </label>
      <label className="grid gap-2"><span className="font-bold">Une gêne ou une blessure ? (facultatif)</span>
        <textarea className="champ" name="discomfort" rows={2} maxLength={300} defaultValue={fitness?.discomfort ?? ""} />
        <span className="text-base text-cendre">Aucun autre joueur ne voit cette réponse. Elle est transmise au coach IA seulement si tu l'actives. En cas de douleur, arrête l'exercice et demande un avis médical.</span>
      </label>
      <Message result={result} />
      <button className="btn btn-braise" disabled={pending}>{pending ? "Un instant…" : fitness ? "Enregistrer" : "Commencer l'aventure"}</button>
    </form>
  );
}

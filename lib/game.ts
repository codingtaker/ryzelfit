export type Level = "debutant" | "intermediaire" | "avance";
export type Unit = "reps" | "secondes" | "minutes";
export type QuestStatus = "a_faire" | "en_attente" | "validee" | "refusee";

export type Quest = {
  id: string; user_id: string; created_by: string | null; source: "programme" | "perso" | "ami";
  title: string; instruction: string | null; sets: number; target: number; unit: Unit;
  xp: number; quest_date: string; status: QuestStatus;
};
export type Profile = {
  id: string; username: string | null; level: Level; timezone: string; xp: number; onboarded_at: string | null;
};

export const RANKS = [
  { letter: "E", xp: 0 }, { letter: "D", xp: 300 }, { letter: "C", xp: 1000 },
  { letter: "B", xp: 2500 }, { letter: "A", xp: 5000 }, { letter: "S", xp: 10000 },
];

export function rankOf(xp: number) {
  const index = RANKS.findLastIndex((r) => xp >= r.xp);
  const rank = RANKS[index];
  const next = RANKS[index + 1] ?? null;
  const progress = next ? (xp - rank.xp) / (next.xp - rank.xp) : 1;
  return { letter: rank.letter, next, progress };
}

export const LEVELS: { id: Level; name: string; hint: string; xp: number }[] = [
  { id: "debutant", name: "Débutant", hint: "Je reprends ou je commence", xp: 10 },
  { id: "intermediaire", name: "Intermédiaire", hint: "Je bouge chaque semaine", xp: 20 },
  { id: "avance", name: "Avancé", hint: "Je m'entraîne depuis longtemps", xp: 30 },
];
export const levelName = (l: Level) => LEVELS.find((x) => x.id === l)!.name;

export const UNITS: Record<Unit, string> = { reps: "répétitions", secondes: "secondes", minutes: "minutes" };

export function goal(q: Pick<Quest, "sets" | "target" | "unit">) {
  return q.sets > 1 ? `${q.sets} × ${q.target} ${UNITS[q.unit]}` : `${q.target} ${UNITS[q.unit]}`;
}

export const nf = new Intl.NumberFormat("fr-FR");

export function longDate(iso: string) {
  return new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })
    .format(new Date(`${iso}T00:00:00Z`));
}

/** N'accepte qu'un chemin interne, pour ne jamais rediriger hors du site. */
export function safeNext(next: unknown): string {
  return typeof next === "string" && /^\/(?![/\\])[\w\-/]*$/.test(next) ? next : "/";
}

export type Flames = { user_id: string; streak: number; best: number; jokers: number; done_today: boolean; duo: number };

export const BADGES: { id: string; name: string; how: string; mark: string }[] = [
  { id: "premiere", name: "Premier sang", how: "Faire valider une première quête", mark: "I" },
  { id: "parfaite", name: "Journée parfaite", how: "Terminer les trois quêtes d'un jour", mark: "III" },
  { id: "flamme_7", name: "Flamme vive", how: "Tenir une flamme de 7 jours", mark: "7" },
  { id: "flamme_30", name: "Brasier", how: "Tenir une flamme de 30 jours", mark: "30" },
  { id: "duo_7", name: "Frères d'armes", how: "Tenir une flamme de duo de 7 jours", mark: "2" },
  { id: "leve_tot", name: "Lève-tôt", how: "Envoyer une preuve entre 4 h et 7 h", mark: "V" },
  { id: "juge_10", name: "Juge", how: "Juger 10 preuves d'alliés", mark: "X" },
  { id: "phenix", name: "Phénix", how: "Revenir après une semaine d'arrêt", mark: "R" },
  { id: "centurion", name: "Centurion", how: "Faire valider 100 quêtes", mark: "C" },
];
export const days = (n: number) => `${n} jour${n > 1 ? "s" : ""}`;

export type Level = "debutant" | "intermediaire" | "avance";
export type Unit = "reps" | "secondes" | "minutes";
export type QuestStatus = "a_faire" | "en_attente" | "validee" | "refusee";

export type Quest = {
  id: string; user_id: string; created_by: string | null; source: "programme" | "perso" | "ami" | "surprise" | "retour" | "evenement";
  title: string; instruction: string | null; sets: number; target: number; unit: Unit;
  xp: number; quest_date: string; status: QuestStatus; exercise_id: string | null; rest_seconds: number | null; expires_at: string | null; solo: boolean;
};
/** Mêmes motifs que la table `reports`. */
export const REPORT_REASONS = [
  { id: "nudite", label: "Nudité ou contenu sexuel" },
  { id: "violence", label: "Violence ou danger" },
  { id: "harcelement", label: "Harcèlement ou haine" },
  { id: "mineur", label: "Un enfant est en danger ou filmé" },
  { id: "triche", label: "Triche" },
  { id: "autre", label: "Autre" },
];
export type FriendRequest = { player: string; username: string; avatar: string; level: Profile["level"]; sent: boolean };
export type Reward = { id: string; kind: "titre" | "cadre"; name: string };
export type Profile = {
  id: string; username: string | null; level: Level; timezone: string; xp: number; onboarded_at: string | null; avatar: string; title: string | null; frame: string | null;
};

/** Mêmes listes que la contrainte de profiles.avatar. */
export const AVATAR_MARKS = [
  { id: "flamme", name: "Flamme" }, { id: "epee", name: "Épée" }, { id: "bouclier", name: "Bouclier" }, { id: "marteau", name: "Marteau" },
  { id: "montagne", name: "Montagne" }, { id: "eclair", name: "Éclair" }, { id: "etoile", name: "Étoile" }, { id: "lune", name: "Lune" },
];
export const AVATAR_COLORS = [
  { id: "braise", name: "Braise", value: "#e8242e" }, { id: "laiton", name: "Laiton", value: "#dcb562" },
  { id: "mousse", name: "Mousse", value: "#9cc682" }, { id: "ciel", name: "Ciel", value: "#8fbfe0" },
];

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

export type Program = {
  id: string; starts_on: string; origin: "ia" | "type"; message: string | null; feeling: string | null;
  program_items: { day: number; position: number; exercise_id: string; sets: number; target: number; rest_seconds: number; exercises: { name: string; unit: Unit } }[];
};
export const FEELINGS = [["facile", "Facile"], ["correct", "Correct"], ["dur", "Dur"]] as const;

export type GameEvent = { id: string; title: string; pitch: string; caution: string; starts_at: string; ends_at: string };
/** `last` : le dernier jour joué, la veille de la borne de fin. */
export const eventDate = (iso: string, last = false) =>
  new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(Date.parse(iso) - (last ? 1000 : 0)));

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
  { id: "premiere", name: "Premier sang", how: "Terminer une première quête", mark: "I" },
  { id: "parfaite", name: "Journée parfaite", how: "Terminer les trois quêtes d'un jour", mark: "III" },
  { id: "flamme_7", name: "Flamme vive", how: "Tenir une flamme de 7 jours", mark: "7" },
  { id: "flamme_30", name: "Brasier", how: "Tenir une flamme de 30 jours", mark: "30" },
  { id: "duo_7", name: "Frères d'armes", how: "Tenir une flamme de duo de 7 jours", mark: "2" },
  { id: "leve_tot", name: "Lève-tôt", how: "Envoyer une preuve entre 4 h et 7 h", mark: "V" },
  { id: "juge_10", name: "Juge", how: "Juger 10 preuves d'alliés", mark: "X" },
  { id: "boss_5", name: "Tueur de boss", how: "Vaincre cinq boss en raid", mark: "B" },
  { id: "phenix", name: "Phénix", how: "Revenir après une semaine d'arrêt", mark: "R" },
  { id: "tresor", name: "Chasse au trésor", how: "Ouvrir un coffre de la semaine", mark: "T" },
  { id: "centurion", name: "Centurion", how: "Terminer 100 quêtes", mark: "C" },
];
/** Mêmes gains que complete_solo() et first_ally(). */
export const soloXp = (xp: number) => Math.floor(xp / 2);
export const FIRST_ALLY_XP = 50;
export const INTRO_COOKIE = "ryzelfit-intro";
export const days = (n: number) => `${n} jour${n > 1 ? "s" : ""}`;

export type SeasonResult = { month: string; xp: number; active_days: number; place: number | null; players: number; regular: boolean };
/** Même seuil que private.close_seasons(). */
export const REGULAR_DAYS = 12;
/** « de janvier », « d'avril » ; ou « janvier 2027 » pour l'historique. Les mois se comptent en UTC, comme en base. */
export function seasonName(month: string, short = true) {
  const d = new Date(`${month.slice(0, 7)}-01T00:00:00Z`);
  if (!short) return new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" }).format(d);
  const name = new Intl.DateTimeFormat("fr-FR", { month: "long", timeZone: "UTC" }).format(d);
  return (/^[ao]/.test(name) ? "d'" : "de ") + name;
}
/** Jours restants dans le mois, celui-ci compris. */
export const seasonLeft = (now = new Date()) =>
  Math.ceil((Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1) - now.getTime()) / 864e5);
export function seasonEnd() {
  const left = seasonLeft();
  return left <= 1 ? "Dernier jour de la saison." : `Se termine dans ${left} jours.`;
}

export type VersusMode = "brut" | "equitable";
export type Versus = {
  id: string; created_by: string | null; exercise_id: string; mode: VersusMode; days: number; stake: string | null;
  status: "propose" | "en_cours" | "termine" | "refuse" | "annule"; winner_id: string | null;
  created_at: string; ends_at: string | null;
  exercises: { name: string; unit: Unit; instruction: string };
  challenge_members: { user_id: string; goal: number; total: number; percent: number }[];
};
export const VERSUS_XP = 50;
export const VERSUS_MODES: { id: VersusMode; name: string; hint: string }[] = [
  { id: "equitable", name: "Équitable", hint: "Chacun vise un objectif, que tu fixes. Le plus haut pourcentage gagne, 150 % au maximum." },
  { id: "brut", name: "Brut", hint: "Le plus grand total gagne, sans tenir compte du niveau." },
];
export const VERSUS_DAYS = [1, 3, 7] as const;
/** Même calcul que propose_versus() : une semaine laisse deux jours de repos. */
export const versusGoal = (daily: number, duration: number) => daily * Math.min(duration, 5);
/** Même limite que propose_versus(). */
export const versusMax = (unit: Unit, duration: number) => ({ reps: 500, secondes: 3600, minutes: 180 })[unit] * Math.min(duration, 5);
export const percent = (n: number) => `${nf.format(Math.floor(n))} %`;

export function endTime(iso: string, timeZone: string) {
  return new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone })
    .format(new Date(iso));
}

export type NotificationSettings = {
  quests: boolean; proofs: boolean; flame: boolean; versus: boolean; nudges: boolean; quiet_start: number; quiet_end: number;
};

export type Boss = { id: string; name: string; factor: number };
export type Raid = {
  id: string; created_by: string | null; days: number; status: "recrute" | "en_cours" | "gagne" | "perdu" | "annule";
  hp: number | null; damage: number; ends_at: string | null; raid_bosses: Boss;
  raid_members: { user_id: string; username: string; answer: "invite" | "accepte" | "refuse"; daily: number; damage: number }[];
};
export const RAID_FIELDS = "id, created_by, days, status, hp, damage, ends_at, raid_bosses(id, name, factor), raid_members(user_id, username, answer, daily, damage)";
export const RAID_XP = 100;
export const RAID_DAYS = [3, 5, 7] as const;
export const RAID_RULE = "Une répétition retire un point, deux secondes tenues aussi, une minute en retire deux.";
/** Même calcul que private.start_raid(). */
export const raidHp = (daily: number[], duration: number, factor: number) =>
  Math.round(daily.reduce((a, b) => a + b, 0) * (duration === 7 ? 5 : duration === 5 ? 4 : 3) * factor);

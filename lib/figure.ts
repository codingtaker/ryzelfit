/** Un personnage articulé, vu de profil et tourné vers la droite. Angles en degrés : 0 à droite, 90 vers le bas. */
export type Pt = [number, number];
export type Pose = {
  /** Du bassin vers les épaules. */
  torso: number;
  /** Cuisse, tibia, pied. La jambe avant est claire, l'autre plus sombre. */
  leg: [number, number, number]; leg2?: [number, number, number];
  /** Bras, avant-bras. */
  arm: [number, number]; arm2?: [number, number];
  /** Direction de la tête, si elle ne suit pas le buste. */
  head?: number;
  /** Hauteur au-dessus du sol. */
  lift?: number;
  prop?: "halteres" | "goblet" | "elastique-pieds" | "elastique-mur" | "marche" | "velo" | "rameur" | "barre" | "chaise" | "siege" | "banc" | "sac";
  /** Ce qui porte le corps quand ce ne sont pas les pieds. */
  on?: "mains" | "dos" | "ventre";
  /** Vu de face : milieu des épaules, et écart des mains au sol. */
  front?: { x: number; y: number; hands: number };
  arrow?: "haut" | "bas" | "avant" | "arriere";
};
const TORSO = 50, THIGH = 40, SHIN = 38, FOOT = 13, UPPER = 27, FORE = 26;
export const STEP = 26, BENCH = 40;

const go = ([x, y]: Pt, angle: number, length: number): Pt => [x + Math.cos((angle * Math.PI) / 180) * length, y + Math.sin((angle * Math.PI) / 180) * length];

export function skeleton(p: Pose) {
  const hip: Pt = [0, 0], shoulder = go(hip, p.torso, TORSO);
  const limb = (from: Pt, parts: [number, number][]) => parts.reduce<Pt[]>((all, [a, l]) => [...all, go(all.at(-1)!, a, l)], [from]);
  const leg = ([a, b, c]: [number, number, number]) => limb(hip, [[a, THIGH], [b, SHIN], [c, FOOT]]);
  const arm = ([a, b]: [number, number]) => limb(shoulder, [[a, UPPER], [b, FORE]]);
  const s = { hip, shoulder, head: go(shoulder, p.head ?? p.torso, 21), leg: leg(p.leg), leg2: leg(p.leg2 ?? p.leg), arm: arm(p.arm), arm2: arm(p.arm2 ?? p.arm) };
  // Tout repose sur le point le plus bas, à y = 0.
  const points = [hip, shoulder, s.head, ...s.leg, ...s.leg2, ...s.arm, ...s.arm2];
  const seat = p.prop === "velo" ? -78 : p.prop === "rameur" ? -22 : null;
  const down = seat === null ? Math.max(...points.map(([, y]) => y)) + (p.lift ?? 0) : -seat;
  const xs = points.map(([x]) => x), mid = (Math.min(...xs) + Math.max(...xs)) / 2;
  const move = ([x, y]: Pt): Pt => [x - mid, y - down];
  return { hip: move(hip), shoulder: move(shoulder), head: move(s.head), leg: s.leg.map(move), leg2: s.leg2.map(move), arm: s.arm.map(move), arm2: s.arm2.map(move) };
}

/** Le coude d'un bras vu de face, plié vers l'extérieur. */
export function elbow([x, y]: Pt, [hx, hy]: Pt, side: 1 | -1): Pt {
  const L = 38, dx = hx - x, dy = hy - y, d = Math.hypot(dx, dy), h = Math.sqrt(Math.max(0, L * L - (d * d) / 4));
  return [x + dx / 2 + (side * dy * h) / d, y + dy / 2 - (side * dx * h) / d];
}

/** Le haut du dessin : le même pour toutes les étapes d'un exercice, pour garder la même échelle. */
export const topOf = (poses: Pose[]) => Math.min(-120, ...poses.flatMap((p) => { const s = skeleton(p); return [s.head[1] - 18, ...[...s.arm, ...s.arm2].map(([, y]) => y - 16)]; }));

/** Hauteur de la barre de traction : bras tendus, les pieds ne touchent pas le sol. */
export const BAR = 200;
/** Suspendu : les mains restent sur la barre, quelle que soit la position. */
export const hang = (pose: Pose): Pose => ({ ...pose, prop: "barre", lift: BAR + skeleton(pose).arm.at(-1)![1] });

const sin = (a: number) => Math.sin((a * Math.PI) / 180);
/** Corps droit, en appui sur les mains ou les avant-bras. `raised` : pieds sur une marche. */
export function plank(arm: [number, number], { knees = false, raised = 0, bench = 0 } = {}): Pose {
  const height = bench + sin(arm[0]) * UPPER + sin(arm[1]) * FORE;
  const a = (Math.asin((height - (knees ? 0 : 11 + raised)) / (TORSO + THIGH + (knees ? 0 : SHIN))) * 180) / Math.PI;
  return { torso: -a, leg: [180 - a, knees ? 215 : 180 - a, knees ? 250 : 58], arm, prop: raised ? "marche" : bench ? "banc" : undefined };
}

// Règles du coach visuel, sur des silhouettes construites à partir d'angles connus.
import test from "node:test";
import assert from "node:assert/strict";
import { beepFor, Coach, moveOf } from "../lib/pose.ts";

const rad = (d) => d * Math.PI / 180;
/** Silhouette vue de profil. `lean` : inclinaison du buste depuis la verticale ; `sag` : bassin sous (+) ou sur (-) la ligne. */
function body({ lean = 10, knee = 170, elbow = 165, sag = 0, seen = 0.95, x = 0 }) {
  const pts = Array.from({ length: 33 }, () => [0, 0]);
  const hip = [0, 0], shoulder = [-0.5 * Math.sin(rad(lean)), -0.5 * Math.cos(rad(lean))];
  // Jambes dans le prolongement du buste, pliées au genou.
  const back = [hip[0] - shoulder[0], hip[1] - shoulder[1]].map((v) => v / 0.5);
  const turn = ([a, b], d) => [a * Math.cos(rad(d)) - b * Math.sin(rad(d)), a * Math.sin(rad(d)) + b * Math.cos(rad(d))];
  const thigh = lean > 45 ? turn(back, sag) : turn([0, 1], (180 - knee) / 2);
  const shin = turn(thigh, -(180 - knee));
  const k = [hip[0] + thigh[0] * 0.4, hip[1] + thigh[1] * 0.4], a = [k[0] + shin[0] * 0.4, k[1] + shin[1] * 0.4];
  const arm = [0, 1], fore = turn(arm, 180 - elbow);
  const e = [shoulder[0] + arm[0] * 0.3, shoulder[1] + arm[1] * 0.3], w = [e[0] + fore[0] * 0.25, e[1] + fore[1] * 0.25];
  for (const [i, p] of [[11, shoulder], [13, e], [15, w], [23, hip], [25, k], [27, a]]) pts[i] = pts[i + 1] = p;
  const world = pts.map(([px, py]) => ({ x: px, y: py, z: 0, visibility: seen }));
  return [world.map((p) => ({ ...p, x: 0.5 + x + p.x * 0.4, y: 0.5 + p.y * 0.4 })), world];
}
/** Fente de profil : cuisse avant levée, tibia avant et cuisse arrière verticaux. */
function lunge({ knee, lean = 8 }) {
  const [, world] = body({ lean }), f = rad(180 - knee);
  const put = (i, x, y) => Object.assign(world[i], { x, y });
  put(25, 0.4 * Math.sin(f), 0.4 * Math.cos(f)); put(27, 0.4 * Math.sin(f), 0.4 * Math.cos(f) + 0.4);
  put(26, 0, 0.4); put(28, -0.4 * Math.sin(f), 0.4 + 0.4 * Math.cos(f));
  return [world.map((p) => ({ ...p, x: 0.5 + p.x * 0.4, y: 0.5 + p.y * 0.4 })), world];
}
/** Rejoue une suite de poses à dix images par seconde et rend tous les verdicts. */
function play(move, frames) {
  const coach = new Coach(move);
  return frames.map((f, i) => coach.read(...(f ? (f.lunge ? lunge(f) : body(f)) : [null, null]), 2000 + i * 100, 1));
}
const wave = (reps, make, low, high) => Array.from({ length: reps * 20 + 5 }, (_, i) =>
  make(high - (high - low) * (1 - Math.cos(Math.min(i, reps * 20) / 20 * 2 * Math.PI)) / 2));
const squats = (n, low, lean = 15) => wave(n, (knee) => ({ knee, lean }), low, 172);
const pushes = (n, low, sag = 0) => wave(n, (elbow) => ({ elbow, lean: 78, sag }), low, 165);
const end = (v) => v.at(-1);
const hints = (v) => new Set(v.filter((x) => x.tone === "mal").map((x) => x.hint));

test("les gestes reconnus", () => {
  assert.equal(moveOf("squats", "x", "reps"), "squat");
  assert.equal(moveOf("pompes_genoux", "x", "reps"), "pompe_genoux");
  assert.equal(moveOf(null, " Pompes ", "reps"), "pompe");
  assert.equal(moveOf("fentes", "x", "reps"), "fente");
  assert.equal(moveOf("gainage", "x", "secondes"), "gainage");
  for (const e of ["gainage_lateral", "squats_sautes", "pompes_declinees"]) assert.equal(moveOf(e, "Squats", "reps"), null);
  for (const t of ["20 pompes", "Faire des pompes !", "Push-ups", "3 x 10 pompes"]) assert.equal(moveOf(null, t, "reps"), "pompe", t);
  assert.equal(moveOf(null, "Pompes sur les genoux", "reps"), "pompe_genoux");
  assert.equal(moveOf("squats_goblet", "x", "reps"), "squat");
  for (const t of ["Courir 5 km", "Squats sautés", "Pompes déclinées", "Pompes et squats"]) assert.equal(moveOf(null, t, "reps"), null, t);
  // L'unité doit suivre : on ne compte pas des secondes de squats.
  assert.equal(moveOf(null, "Squats", "secondes"), null);
  assert.equal(moveOf(null, "Gainage", "reps"), null);
});

test("de bons squats sont comptés et restent verts", () => {
  const v = play("squat", squats(5, 80));
  assert.deepEqual([end(v).reps, end(v).good], [5, 5]);
  assert.equal(hints(v).size, 0);
});

test("un demi-squat passe au rouge", () => {
  const v = play("squat", squats(3, 121));
  assert.deepEqual([end(v).reps, end(v).good], [3, 0]);
  assert.deepEqual([...hints(v)], ["Descends plus bas"]);
});

test("un dos trop penché est signalé", () => {
  // Le buste plonge avec la descente, de 15 à 70 degrés.
  const v = play("squat", wave(2, (knee) => ({ knee, lean: 15 + 55 * (172 - knee) / 92 }), 80, 172));
  assert.ok(hints(v).has("Redresse le dos"));
  assert.equal(end(v).reps, 2);
});

test("de bonnes pompes sont comptées et restent vertes", () => {
  const v = play("pompe", pushes(4, 75));
  assert.deepEqual([end(v).reps, end(v).good], [4, 4]);
  assert.equal(hints(v).size, 0);
});

test("le bassin est jugé dans le bon sens", () => {
  const sens = [40, -40].map((sag) => [...hints(play("pompe", pushes(1, 75, sag)))]);
  assert.deepEqual(sens.map((s) => s.length), [1, 1]);
  assert.deepEqual(new Set(sens.flat()), new Set(["Ton bassin s'affaisse, serre le ventre", "Baisse les fesses"]));
  // Hanche plus basse que la ligne épaule-pied : affaissée.
  for (const sag of [40, -40]) {
    const [p] = body({ lean: 78, sag });
    const low = p[23].y > p[11].y + (p[27].y - p[11].y) * (p[23].x - p[11].x) / (p[27].x - p[11].x);
    assert.equal(hints(play("pompe", pushes(1, 75, sag))).has("Ton bassin s'affaisse, serre le ventre"), low);
  }
});

test("le mauvais exercice est signalé, sans rien compter", () => {
  const a = end(play("squat", pushes(3, 75))), b = end(play("pompe", squats(3, 80)));
  assert.deepEqual([a.hint, a.reps], ["On dirait des pompes, pas des squats", 0]);
  assert.deepEqual([b.hint, b.reps], ["On dirait des squats, pas des pompes", 0]);
});

test("un corps coupé, absent ou mal vu n'est pas jugé", () => {
  for (const f of [null, { seen: 0.2 }, { x: 0.6 }]) assert.equal(end(play("squat", [f, f, f])).tone, "attente");
});

test("un tremblement ou une perte de vue n'ajoute pas de répétition", () => {
  assert.equal(end(play("squat", [{ knee: 170 }, { knee: 170 }, { knee: 90 }, { knee: 170 }, { knee: 170 }, { knee: 170 }])).reps, 0);
  assert.equal(end(play("squat", [{ knee: 170 }, { knee: 80 }, { knee: 80 }, ...Array(20).fill(null), { knee: 170 }, { knee: 170 }])).reps, 0);
});

test("un bip par bonne répétition, un seul par faute qui dure", () => {
  const sounds = (v) => v.map((x, i) => beepFor(v[i - 1], x)).filter(Boolean);
  assert.deepEqual(sounds(play("squat", squats(3, 80))), ["bien", "bien", "bien"]);
  assert.deepEqual(sounds(play("squat", squats(3, 121))), ["mal", "mal", "mal"]);
  assert.deepEqual(sounds(play("squat", pushes(4, 75))), ["mal"]);
});

const lunges = (n, low, lean) => wave(n, (knee) => ({ lunge: true, knee, lean }), low, 172);
test("de bonnes fentes sont comptées", () => {
  const v = play("fente", lunges(4, 85));
  assert.deepEqual([end(v).reps, end(v).good, hints(v).size], [4, 4, 0]);
});

test("fentes et squats ne se confondent pas", () => {
  assert.deepEqual([...hints(play("fente", squats(3, 80)))], ["Fais un grand pas en avant"]);
  assert.deepEqual([...hints(play("squat", lunges(3, 85)))], ["Garde les pieds côte à côte"]);
  assert.ok(hints(play("fente", lunges(2, 85, 52))).has("Redresse le dos"));
});

const plank = (n, more = {}) => Array(n).fill({ lean: 80, knee: 178, elbow: 90, ...more });
test("le gainage compte les secondes tenues", () => {
  const v = play("gainage", plank(121));
  assert.ok(end(v).reps >= 11 && end(v).reps <= 12 && end(v).good === end(v).reps, JSON.stringify(end(v)));
  assert.equal(hints(v).size, 0);
  // Un bip tous les dix secondes, pas à chaque seconde.
  assert.equal(v.filter((x, i) => beepFor(v[i - 1], x, 10)).length, 1);
});

test("un gainage mal tenu compte, mais pas comme bon", () => {
  const v = end(play("gainage", plank(60, { sag: 40 })));
  assert.equal(v.tone, "mal");
  assert.ok(v.reps >= 5 && v.good <= 1);
  assert.equal(end(play("gainage", plank(20, { knee: 100 }))).hint, "Tends les jambes");
});

test("debout, le gainage ne compte rien", () => assert.equal(end(play("gainage", Array(30).fill({ knee: 175 }))).reps, 0));

test("se relever entre trois séries de gainage n'est pas une pompe", () => {
  const rise = Array(8).fill({ lean: 78, knee: 175, elbow: 168 });
  const v = play("gainage", [...plank(80), ...rise, ...plank(80), ...rise, ...plank(80), ...rise, ...plank(80)]);
  assert.ok(![...hints(v)].some((h) => h.includes("pompes")));
  assert.ok(hints(play("gainage", pushes(3, 75))).has("On dirait des pompes, pas du gainage"));
});

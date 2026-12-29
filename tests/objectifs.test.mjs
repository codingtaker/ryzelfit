// Objectifs choisis en versus, et quêtes créées depuis la liste des exercices.
import assert from "node:assert/strict";
import { openBase, files, id, ok, refuse as no, done } from "./base.mjs";
const { db, migrate, as } = await openBase();
await migrate(files);
const [A, B, C] = ["a", "b", "c"].map(id);
const q = async (s, p = []) => (await db.query(s, p)).rows;
for (const u of [A, B, C]) await q("insert into auth.users values ($1)", [u]);
for (const [u, n, l] of [[A, "Alpha", "debutant"], [B, "Beta", "avance"], [C, "Gamma", "debutant"]])
  await as(u, `select complete_onboarding($1,$2,'UTC','forme','aucun',5::smallint,'')`, [n, l]);
await q("insert into friendships values ($1,$2)", [A, B]);
const propose = (goal, rival, days = 3, exercise = "pompes") =>
  as(A, "select propose_versus($1,$2,'equitable',$3::smallint,'',$4,$5) id", [B, exercise, days, goal, rival]).then((r) => r[0].id);
const goals = async (v) => [A, B].map((u) => u).reduce(async (all, u) => [...await all, (await q("select goal from challenge_members where challenge_id=$1 and user_id=$2", [v, u]))[0].goal], []);
const clear = () => q("delete from challenges");

assert.deepEqual(await goals(await propose(30, 30)), [30, 30]); await clear();
assert.deepEqual(await goals(await propose(20, 90)), [20, 90]); await clear();
ok("même objectif, ou un chacun");
assert.deepEqual(await goals(await propose(null, null)), [24, 240]); await clear();
assert.deepEqual(await goals(await propose(50, null)), [50, 240]); await clear();
const [old] = await as(A, "select propose_versus(p_opponent=>$1,p_exercise=>'pompes',p_mode=>'brut',p_days=>1::smallint,p_stake=>'') id", [B]);
assert.deepEqual(await goals(old.id), [8, 80]); await clear();
ok("sans choix, l'objectif du niveau ; l'ancien appel marche encore");
for (const [a, b] of [[0, 10], [10, 0], [-5, 10], [1501, 10], [10, 1501]]) await no(/entre 1 et 1500/, () => propose(a, b));
assert.deepEqual(await goals(await propose(1500, 1)), [1500, 1]); await clear();
await no(/entre 1 et 900/, () => propose(901, 10, 7, "course"));
ok("limites selon la durée et l'unité");

const v = await propose(30, 30);
await as(B, "select answer_versus($1,true)", [v]);
await q("update challenge_members set total=case when user_id=$1 then 33 else 30 end", [A]);
await q("update challenges set ends_at=now()-interval '1 minute'");
await as(A, "select refresh_versus()");
assert.equal((await q("select winner_id from challenges where id=$1", [v]))[0].winner_id, A);
ok("même objectif : le plus grand total gagne");

const create = (exercise, title = "", unit = "reps", to = [A]) =>
  as(A, "select create_quests($1,$2,3::smallint,10::smallint,$3::unite,'debutant',array[private_today()],$4)".replace("private_today()", "(now() at time zone 'UTC')::date"), [to, title, unit, exercise]);
await create("gainage", "", "reps", [A, B]);
const made = await q("select user_id, title, unit::text, exercise_id, instruction is not null as told, source::text from quests where exercise_id='gainage' and source<>'programme' order by user_id");
assert.deepEqual(made, [
  { user_id: A, title: "Gainage", unit: "secondes", exercise_id: "gainage", told: true, source: "perso" },
  { user_id: B, title: "Gainage", unit: "secondes", exercise_id: "gainage", told: true, source: "ami" }]);
ok("quête de la liste : nom, unité et consigne viennent de l'exercice");
await create(null, " Corde à sauter ");
assert.deepEqual(await q("select title, exercise_id, instruction from quests where title like 'Corde%'"), [{ title: "Corde à sauter", exercise_id: null, instruction: null }]);
ok("autre exercice : nom libre");
await no(/de la liste/, () => create("inconnu"));
await no(/ou un ami/, () => create("squats", "", "reps", [C]));
await no(/permission denied/, () => as("", "select propose_versus($1,'pompes','brut',1::smallint,'')", [B], "anon"));
await no(/permission denied/, () => as("", "select create_quests(array[$1::uuid],'x',1::smallint,1::smallint,'reps','debutant',array[now()::date])", [A], "anon"));
done();

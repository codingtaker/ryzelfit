// Rappels : matin, heure habituelle, soir, dernière alerte, absence. Rien une fois la journée faite.
import assert from "node:assert/strict";
import { openBase, files, id, ok, refuse as no, done } from "./base.mjs";
const { db, migrate, as } = await openBase();
await migrate(files);
const [A, B] = ["a", "b"].map(id);
const q = async (s, p = []) => (await db.query(s, p)).rows;
const claim = () => as("", "select * from claim_notifications($1)", [[A]], "service_role");
for (const u of [A, B]) await q("insert into auth.users values ($1)", [u]);
for (const [u, n] of [[A, "Alpha"], [B, "Beta"]]) await as(u, `select complete_onboarding($1,'debutant','UTC','forme','aucun',5::smallint,'')`, [n]);
await as(A, "select save_push('https://fcm.googleapis.com/fcm/send/a',$1,$2)", ["B".repeat(87), "a".repeat(22)]);
const at = async (hour) => {
  const utc = (await q("select extract(hour from now() at time zone 'UTC')::int h"))[0].h;
  let shift = hour - utc; if (shift > 12) shift -= 24; if (shift < -12) shift += 24;
  await q("update profiles set timezone=$1", [`Etc/GMT${shift > 0 ? "-" : "+"}${Math.abs(shift)}`]);
};
const reset = () => q("delete from notifications");
/** Inscription il y a n jours, jours joués comptés à rebours, jours de repos à rebours. */
const life = async (since, played, rest = []) => {
  await reset(); await q("delete from quests"); await q("delete from programs");
  await q("update profiles set onboarded_at=now()-make_interval(days=>$1)", [since]);
  for (const d of played) await q("insert into quests(user_id,source,title,sets,target,unit,xp,quest_date,status) values($1,'perso','Squats',1,5,'reps',10,private.today($1)-$2::int,'validee')", [A, d]);
  // Une semaine de programme par jour de la vie du joueur, avec des quêtes tous les jours sauf ceux de repos.
  for (let w = 0; w * 7 <= since + 6; w++) {
    const [p] = await q("insert into programs(user_id,starts_on) values($1,private.start_day($1)+$2::int) returning id, private.today($1)-starts_on ago", [A, w * 7]);
    for (let day = 1; day <= 7; day++) if (!rest.includes(p.ago - day + 1))
      await q("insert into program_items(program_id,day,position,exercise_id,sets,target,rest_seconds) values($1,$2,1,'squats',2,8,60)", [p.id, day]);
  }
};
const all = async () => { const out = []; for (let i = 0; i < 8; i++) { const [m] = await claim(); if (!m) break; out.push(m.details.moment ?? m.topic); } return out; };
const day = async (hours) => { const out = {}; for (const h of hours) { await at(h); const m = await all(); if (m.length) out[h] = m; } return out; };
const HOURS = [6, 7, 9, 12, 16, 17, 18, 19, 20, 21, 22, 23];
// Les changements de fuseau rapprochent les envois : on les recule pour simuler le temps qui passe.
const past = () => q("update notifications set sent_at=sent_at-interval '50 minutes'");

await at(8); await life(10, [1, 2, 3]);
let m = await all();
assert.deepEqual(m, ["quetes"]);
await at(16); assert.deepEqual(await all(), []);
await at(17); [m] = await claim();
assert.equal(m.topic, "rappel"); assert.deepEqual(m.details, { jours: 3, soir: false, allies: [] });
await at(18); assert.deepEqual(await all(), []);
await at(19); assert.deepEqual(await all(), ["soir"]);
await at(20); assert.deepEqual(await all(), []);
await at(21); assert.deepEqual(await all(), []);
await past(); [m] = await claim();
assert.deepEqual(m.details, { jours: 3, joker: false, heures: 3, moment: "fin" });
assert.deepEqual(await all(), []);
await at(22); assert.deepEqual(await all(), []);
ok("journée type : matin, 17 h, 19 h, 21 h, puis la nuit");

await at(12); await life(10, [0, 1, 2]);
assert.deepEqual(await day(HOURS), {});
ok("journée faite : aucun rappel");
await at(12); await life(10, [1, 2], [0]);
assert.deepEqual(await day(HOURS), {});
ok("jour de repos : aucun rappel");

await at(19); await life(10, [5, 6], []); await at(12); await life(3, []);
assert.deepEqual(await day([17, 19]), { 17: ["rappel"], 19: ["rappel"] });
ok("sans flamme : le soir invite à en allumer une");

// Flamme perdue ou sauvée pendant la nuit
await at(8); await life(10, [2, 3, 4]);
[m] = await claim(); assert.deepEqual(m.details, { jours: 3, joker: false, heures: 16, moment: "eteinte" });
assert.deepEqual(await all(), []);
await at(8); await life(12, [2, 3, 4, 5, 6, 7, 8]);
[m] = await claim(); assert.deepEqual([m.details.moment, m.details.jours], ["joker", 7]);
await life(10, [3, 4, 5]); assert.deepEqual(await all(), ["quetes"]);
ok("flamme éteinte ou joker utilisé : la nouvelle du matin, une fois");

// Heure habituelle, alliés actifs
await q("insert into friendships values ($1,$2)", [A, B]);
await at(12); await life(10, [1, 2]);
const [p] = await q("select id from quests where user_id=$1 limit 1", [A]);
await q("insert into proofs(quest_id,user_id,reviewer_id,attempt,path,reported,gesture,status,created_at) values($1,$2,$3,1,'x',5,'x','validee',now()-interval '1 day')", [p.id, A, B]);
await q("insert into quests(user_id,source,title,sets,target,unit,xp,quest_date,status) values($1,'perso','Squats',1,5,'reps',10,private.today($1),'validee')", [B]);
[m] = await claim();
assert.equal(m?.topic, "rappel"); assert.deepEqual(m.details.allies, ["Beta"]);
ok("rappel à l'heure habituelle, avec l'allié qui a déjà joué");
await q("delete from friendships");

// Absence : de plus en plus rare
const seen = [];
for (let d = 1; d <= 40; d++) {
  await at(17); await life(d + 1, [d]);
  const t = await all();
  if (t.includes("absence")) { seen.push(d); assert.deepEqual(t, ["absence"]); } else if (d > 3) assert.deepEqual(t, [], "jour " + d);
}
assert.deepEqual(seen, [4, 6, 9, 14, 21, 30]);
ok("absence : 4, 6, 9, 14, 21, 30 jours, puis silence");

// Réglages
await at(19); await life(10, [1, 2]);
await as(A, "select save_notification_settings(true,true,false,true,22::smallint,7::smallint)");
assert.deepEqual(await all(), []);
await as(A, "select save_notification_settings(false,true,true,true,20::smallint,7::smallint)");
assert.deepEqual(await day([9, 17, 19, 20]), { 19: ["soir"] });
ok("chaque sujet se coupe ; heures calmes dès 20 h respectées");

// Témoin du réveil
const last = async () => (await as(A, "select last_reminder_check() t"))[0].t;
assert.equal(await last(), null);
const svc = (t) => as("", "select check_scheduler($1) r", [t], "service_role").then((r) => r[0].r);
assert.equal(await svc("faux"), false); assert.equal(await last(), null);
assert.equal(await svc((await q("select token from private.scheduler"))[0].token), true);
assert.ok(await last());
ok("dernier passage connu du joueur");
await no(/permission denied/, () => as("", "select last_reminder_check()", [], "anon"));
done();

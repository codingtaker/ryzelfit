// Débuter sans allié : quête déclarée faite, moitié de l'XP, bonus du premier allié.
import assert from "node:assert/strict";
import { openBase, files, id, ok, refuse as no, done } from "./base.mjs";
const { db, migrate, as } = await openBase();
await migrate(files);
const [A, B, C] = ["a", "b", "c"].map(id);
const q = async (s, p = []) => (await db.query(s, p)).rows;
for (const [u, n] of [[A, "Alpha"], [B, "Beta"], [C, "Gamma"]]) {
  await q("insert into auth.users values ($1)", [u]);
  await as(u, `select complete_onboarding($1,'debutant','UTC','forme','aucun',5::smallint,'')`, [n]);
}
const quest = async (u, { xp = 10, day = 0, source = "perso", expires = null } = {}) => (await q(
  `insert into quests(user_id,source,title,sets,target,unit,xp,quest_date,expires_at) values($1,$2,'Squats',2,10,'reps',$3,private.today($1)+$4::int,$5) returning id`, [u, source, xp, day, expires]))[0].id;
const finish = async (u, target) => (await as(u, "select complete_solo($1) n", [target]))[0].n;
const xp = async (u) => (await q("select xp from profiles where id=$1", [u]))[0].xp;

let t = await quest(A);
assert.equal(await finish(A, t), 5);
assert.equal(await xp(A), 5);
assert.deepEqual(await q("select status::text s, solo from quests where id=$1", [t]), [{ s: "validee", solo: true }]);
const [flame] = await as(A, "select streak, done_today from get_flames()");
assert.deepEqual(flame, { streak: 1, done_today: true });
await as(A, "select claim_badges()");
assert.deepEqual((await as(A, "select badge from user_badges")).map((b) => b.badge), ["premiere"]);
assert.equal((await as(A, "select days from chest_status()"))[0].days, 1);
ok("moitié de l'XP, flamme, badge et coffre");

await no(/plus à faire/, () => finish(A, t));
await no(/plus à faire/, async () => finish(A, await quest(B)));
await no(/pas pour aujourd'hui/, async () => finish(A, await quest(A, { day: 1 })));
await no(/pas pour aujourd'hui/, async () => finish(A, await quest(A, { day: -1 })));
await no(/surprise est terminée/, async () => finish(A, await quest(A, { source: "surprise", xp: 20, expires: "2020-01-01" })));
await no(/permission denied/, () => as(A, "select complete_solo($1)", [t], "anon"));
await no(/permission denied/, () => as(A, "update quests set solo = true"));

for (let i = 0; i < 3; i++) await finish(A, await quest(A));
await no(/Quatre quêtes/, async () => finish(A, await quest(A)));
assert.equal(await xp(A), 20);

const link = async (u) => (await as(u, "select code from invites"))[0].code;
await as(B, "select accept_invite($1)", [await link(A)]);
assert.equal(await xp(A), 70); assert.equal(await xp(B), 50);
ok("premier allié : 50 XP chacun");
await no(/Tu as un allié/, async () => finish(B, await quest(B)));
await as(C, "select accept_invite($1)", [await link(A)]);
assert.equal(await xp(A), 70); assert.equal(await xp(C), 50);
await as(B, "select remove_friend($1)", [A]);
await q("insert into friendships values ($1,$2)", [A, B]);
assert.equal(await xp(B), 50);
ok("bonus une seule fois");
await as(B, "select remove_friend($1)", [A]);
assert.equal(await finish(B, await quest(B, { xp: 20 })), 10);
ok("sans allié à nouveau : le solo revient");
done();

// Défi du mois : étapes, repos, solo ou validé, classement ouvert, blocage d'un inconnu.
import assert from "node:assert/strict";
import { openBase, files, id, ok, refuse as no, done } from "./base.mjs";
const { db, migrate, as } = await openBase();
await migrate(files);
const [A, B, C, D] = ["a", "b", "c", "d"].map(id);
const q = async (s, p = []) => (await db.query(s, p)).rows;
for (const [u, n] of [[A, "Alpha"], [B, "Beta"], [C, "Gamma"], [D, "Delta"]]) {
  await q("insert into auth.users values ($1)", [u]);
  await as(u, `select complete_onboarding($1,'debutant','UTC','forme','aucun',5::smallint,'')`, [n]);
}
// Les vrais défis ont des dates fixes : on en prend un et on le rend ouvert, quel que soit le jour du test.
const E = "2027-01-planche", F = "2027-02-traction";
await q("update events set starts_at = now() - interval '5 days', ends_at = now() + interval '20 days' where id=$1", [E]);
await q("update events set starts_at = now() + interval '20 days', ends_at = now() + interval '40 days' where id=$1", [F]);
await q("update event_steps set sessions=2, xp=20 where event_id=$1 and position=1", [E]);
const start = async (u, step) => (await as(u, "select start_event_step($1,$2) s", [E, step]))[0].s;
const ranking = (u) => as(u, "select * from event_ranking($1)", [E]);
const age = (u, n) => q("update quests set quest_date = quest_date - $2::int where user_id=$1 and event_id is not null", [u, n]);

for (const r of await q("select event_id, array_agg(position::int order by position) p from event_steps group by 1"))
  assert.deepEqual(r.p, r.p.map((_, i) => i + 1));
assert.deepEqual(await q("select e.id from events e join events f on e.id<f.id and e.starts_at<f.ends_at and f.starts_at<e.ends_at"), []);
ok("étapes sans trou, défis sans chevauchement");

await no(/Rejoins/, () => start(A, 1));
await no(/pas ouvert/, () => as(A, "select join_event($1)", [F]));
await no(/permission denied/, () => as(A, "insert into event_members values ($1,$2)", [E, A]));
await no(/permission denied/, () => as(A, "select event_ranking($1)", [E], "anon"));
for (const u of [A, B, C]) await as(u, "select join_event($1)", [E]);
await as(A, "select join_event($1)", [E]);
assert.equal((await as(A, "select * from event_members")).length, 1);
await no(/étape précédente/, () => start(A, 2));
await no(/introuvable/, () => start(A, 99));

let s = await start(A, 1);
await no(/déjà dans tes quêtes/, () => start(A, 1));
assert.equal((await as(A, "select complete_solo($1) n", [s]))[0].n, 10);
await no(/jour de repos/, () => start(A, 1));
await age(A, 1); await no(/jour de repos/, () => start(A, 1));
await age(A, 1);
await no(/étape précédente/, () => start(A, 2));
await as(A, "select complete_solo($1)", [await start(A, 1)]);
await age(A, 2);
assert.deepEqual((await as(A, "select * from event_progress($1)", [E])).slice(0, 3),
  [{ step: 1, done: 2, unlocked: true }, { step: 2, done: 0, unlocked: true }, { step: 3, done: 0, unlocked: false }]);
ok("deux séances ouvrent l'étape suivante, avec un jour de repos");
await start(A, 2);

// B s'allie à D : sa séance est filmée, D la valide, XP entière.
await q("insert into friendships values ($1,$2)", [B, D]);
s = await start(B, 1);
await no(/Tu as un allié/, () => as(B, "select complete_solo($1)", [s]));
const path = `${B}/${s}/x.mp4`;
await q("insert into storage.objects(bucket_id,name) values('preuves',$1)", [path]);
const proof = (await as(B, "select submit_group_proof($1,$2,30,$3::uuid[],false) p", [s, path, [D]]))[0].p;
assert.equal((await ranking(B)).find((r) => r.user_id === B).xp, 0);
await as(D, "select review_proof($1,true,null)", [proof]);
assert.deepEqual((await ranking(C)).map((r) => [r.place, r.username, r.xp, r.unverified, r.step, r.players]),
  [[1, "Alpha", 20, 20, 1, 3], [1, "Beta", 20, 0, 1, 3], [3, "Gamma", 0, 0, 0, 3]]);
ok("classement entre inconnus, séances solo signalées");
assert.equal((await ranking(D)).length, 3);
ok("classement visible sans participer");

const report = (u, t) => as(u, "select * from report_player($1,(select 'autre'),'')", [t]);
await no(/plus ton allié/, () => report(C, D));
await no(/plus dans le défi/, () => as(C, "select block_rival($1)", [D]));
await no(/plus dans le défi/, () => as(C, "select block_rival($1)", [C]));
await report(C, A);
await as(C, "select block_rival($1)", [A]);
assert.deepEqual((await ranking(C)).map((r) => r.username), ["Beta", "Gamma"]);
assert.ok(!(await ranking(A)).some((r) => r.user_id === C));
const code = (await as(A, "select code from invites"))[0].code;
await assert.rejects(() => as(C, "select accept_invite($1)", [code]));
await as(C, "select unblock_player($1)", [A]);
assert.equal((await ranking(C)).length, 3);
ok("signaler et bloquer un inconnu");
await as(B, "select block_rival($1)", [D]);
assert.equal((await q("select * from friendships where $1 in (user_a,user_b)", [B])).length, 0);
ok("bloquer un allié suit la règle habituelle");

const xp = (await q("select xp from profiles where id=$1", [A]))[0].xp;
await as(A, "select leave_event($1)", [E]);
assert.ok(!(await ranking(C)).some((r) => r.user_id === A));
assert.equal((await q("select count(*)::int n from quests where user_id=$1 and event_id is not null and status='a_faire'", [A]))[0].n, 0);
assert.equal((await q("select xp from profiles where id=$1", [A]))[0].xp, xp);
await as(A, "select join_event($1)", [E]);
assert.equal((await ranking(C)).find((r) => r.user_id === A).xp, 20);
ok("quitter puis revenir");

await q("update events set ends_at = now() - interval '1 minute' where id=$1", [E]);
await age(B, 3);
await no(/terminé/, () => start(B, 1));
await no(/pas ouvert/, () => as(D, "select join_event($1)", [E]));
assert.equal((await ranking(C)).length, 3);
ok("défi terminé : classement figé et lisible");
await q("delete from auth.users where id=$1", [A]);
assert.equal((await q("select count(*)::int n from event_members where user_id=$1", [A]))[0].n, 0);
ok("compte effacé : hors du classement");
done();

// Lien d'invitation : l'accepter crée l'alliance, sauf pour un joueur refusé, retiré ou bloqué.
import assert from "node:assert/strict";
import { openBase, files, id, ok, refuse as no, done } from "./base.mjs";
const { db, migrate, as } = await openBase();
const NEW = files.findIndex((f) => f.endsWith("_invitations.sql"));
await migrate(files.slice(0, NEW));
const [A, B, C, D, E, F] = ["a", "b", "c", "d", "e", "f"].map(id);
const q = async (s, p = []) => (await db.query(s, p)).rows;
for (const u of [A, B, C, D, E, F]) {
  await q("insert into auth.users values ($1)", [u]);
  await as(u, "select complete_onboarding($1,'debutant','UTC','forme','aucun',5::smallint,'')", ["Joueur" + u.at(-1)]);
}
const code = async (u) => (await as(u, "select code from invites"))[0].code;
const open = async (u, host) => (await as(u, "select * from accept_invite($1)", [await code(host)]))[0].allied;
const state = async (u, host) => (await as(u, "select state from invite_state($1)", [await code(host)]))[0]?.state;
const friends = async (a, b) => (await q("select private.are_friends($1,$2) f", [a, b]))[0].f;
const list = async (u) => (await as(u, "select username, sent from friend_requests()")).map((r) => (r.sent ? ">" : "<") + r.username);

// Avant la migration : une demande en attente, une refusée, une alliance terminée.
await open(B, A); await open(C, A); await as(A, "select answer_request($1,false)", [C]);
await open(D, A); await as(A, "select answer_request($1,true)", [D]); await as(A, "select remove_friend($1)", [D]);
await migrate(files.slice(NEW));
assert.deepEqual(await list(A), ["<Joueurb"]);
assert.deepEqual([await state(B, A), await state(C, A), await state(D, A), await state(E, A), await state(A, A)], ["accord", "demande", "demande", "accord", "soi"]);
ok("demandes existantes conservées, état du lien correct");
assert.equal(await open(B, A), true);
assert.deepEqual([await friends(A, B), await state(B, A), await list(A), await list(B)], [true, "allie", [], []]);
ok("une demande restée en attente aboutit en rouvrant le lien");
assert.equal(await open(C, A), false); assert.equal(await open(D, A), false);
assert.deepEqual([await friends(A, C), await friends(A, D), await list(A)], [false, false, ["<Joueurd"]]);
ok("anciens refus et retraits respectés");

const guest = await code(A);
assert.equal((await as("", "select state from invite_state($1)", [guest], "anon"))[0].state, "accord");
assert.equal((await as("", "select state from invite_state('faux')", [], "anon")).length, 0);
await no(/permission denied/, () => as("", "select accept_invite($1)", [guest], "anon"));
await no(/propre lien/, () => open(A, A));
await no(/plus valable/, () => as(E, "select accept_invite('faux')"));
assert.equal(await open(E, A), true); assert.ok(await friends(A, E)); assert.equal(await open(E, A), true);
ok("nouvel ami : alliés tout de suite, sans demande");

// Retrait : celui qui est retiré doit redemander, l'autre non.
await as(A, "select remove_friend($1)", [E]);
assert.equal(await state(E, A), "demande");
assert.equal(await open(E, A), false); assert.equal(await open(E, A), false);
assert.equal(await friends(A, E), false);
await as(E, "select cancel_request($1)", [A]); assert.equal(await open(E, A), false);
await as(A, "select answer_request($1,false)", [E]);
await q("update friend_requests set refused_at=now()-interval '8 days' where sender=$1", [E]);
for (let i = 0; i < 3; i++) assert.equal(await open(E, A), false);
assert.equal(await friends(A, E), false);
ok("ni répétition, ni annulation, ni attente ne contournent un retrait ou un refus");
assert.equal(await open(A, E), true); assert.ok(await friends(A, E));
ok("celui qui a retiré l'autre peut revenir avec son lien");
await as(A, "select block_player($1)", [E]);
assert.equal(await state(E, A), undefined); await no(/plus valable/, () => open(E, A));
await as(A, "select unblock_player($1)", [E]);
assert.equal(await state(E, A), "demande"); assert.equal(await open(E, A), false);
await as(A, "select answer_request($1,true)", [E]); assert.ok(await friends(A, E));
assert.equal(await state(E, A), "allie");
ok("après un blocage levé, il faut une demande, qui peut être acceptée");

// Notification à celui qui a envoyé le lien
const utc = (await q("select extract(hour from now() at time zone 'UTC')::int h"))[0].h;
let shift = 14 - utc; if (shift < -12) shift += 24; if (shift > 12) shift -= 24;
await q("update profiles set timezone=$1", [`Etc/GMT${shift > 0 ? "-" : "+"}${Math.abs(shift)}`]);
for (const u of [E, F]) {
  await as(u, "select save_push($1,$2,$3)", ["https://fcm.googleapis.com/fcm/send/" + u, "B".repeat(87), "a".repeat(22)]);
  await as(u, "select * from open_day()");
}
await q("update surprises set done=true"); await q("delete from friend_requests");
const claim = async (u) => (await as("", "select * from claim_notifications($1)", [[u]], "service_role"))[0];
await open(F, E);
const m = await claim(E);
assert.deepEqual([m.topic, m.details], ["ami", { de: ["Joueurf"], accepte: true }]);
assert.equal(await claim(E), undefined); assert.equal(await claim(F), undefined);
ok("l'hôte est prévenu une fois");
await no(/permission denied/, () => as(A, "select private.link_needs_ok($1,$2)", [A, B]));
await q("delete from auth.users where id=$1", [E]).catch(() => {});
await q("delete from profiles where id=$1", [E]);
assert.equal((await q("select 1 from friend_requests where $1 in (sender,receiver)", [E])).length, 0);
ok("compte effacé sans blocage");
done();

// Demande d'ami : lien, accord, refus discret, annulation, blocage, notifications.
import assert from "node:assert/strict";
import { openBase, files, id, ok, refuse as no, done } from "./base.mjs";
const { db, migrate, as } = await openBase();
const NEW = files.findIndex((f) => f.endsWith("_demandes.sql"));
await migrate(files.slice(0, NEW));
const [A, B, C, D] = ["a", "b", "c", "d"].map(id);
const q = async (s, p = []) => (await db.query(s, p)).rows;
for (const u of [A, B, C, D]) await q("insert into auth.users values ($1)", [u]);
const onboard = (u, n) => as(u, `select complete_onboarding($1,'debutant','UTC','forme','aucun',5::smallint,'')`, [n]);
await onboard(A, "Alpha"); await onboard(B, "Beta"); await onboard(C, "Gamma");
await q("insert into friendships values ($1,$2)", [A, C]);
// La règle du lien a changé ensuite : voir invitations.test.mjs.
await migrate(files.slice(NEW, files.findIndex((f) => f.endsWith("_invitations.sql"))));
const friends = async (a, b) => (await q("select private.are_friends($1,$2) f", [a, b]))[0].f;
assert.ok(await friends(A, C));
ok("alliances existantes conservées");

const code = async (u) => (await as(u, "select code from invites"))[0].code;
const ask = async (u, host) => (await as(u, "select * from accept_invite($1)", [await code(host)]))[0];
const list = async (u) => (await as(u, "select username, sent from friend_requests()")).map((r) => (r.sent ? ">" : "<") + r.username);
const answer = (u, from, yes) => as(u, "select answer_request($1,$2)", [from, yes]);

assert.deepEqual(await ask(B, A), { host: A, allied: false });
await ask(B, A);
assert.equal(await friends(A, B), false);
assert.deepEqual([await list(A), await list(B), await list(C)], [["<Beta"], [">Alpha"], []]);
assert.equal((await as(A, "select 1 from profiles where id=$1", [B])).length, 0);
ok("le lien envoie une demande, une seule, sans créer l'alliance");
await no(/plus en attente/, () => answer(B, A, true));
await no(/plus en attente/, () => answer(C, B, true));
await no(/plus en attente/, () => answer(A, B, null));
await no(/propre lien/, () => ask(A, A));
await no(/plus valable/, () => as(B, "select accept_invite('faux')"));
assert.deepEqual(await ask(C, A), { host: A, allied: true });
assert.deepEqual(await list(A), ["<Beta"]);
await answer(A, B, true);
assert.ok(await friends(A, B));
assert.deepEqual([await list(A), await list(B)], [[], []]);
await no(/plus en attente/, () => answer(A, B, false));
ok("seul le destinataire accepte, une fois");

// Refus
await as(A, "select remove_friend($1)", [B]);
await ask(B, A); await answer(A, B, false);
assert.equal(await friends(A, B), false);
assert.deepEqual([await list(A), await list(B)], [[], [">Alpha"]]);
await ask(B, A);
assert.deepEqual(await list(A), []);
await as(B, "select cancel_request($1)", [A]);
assert.deepEqual(await list(B), []);
await ask(B, A);
assert.deepEqual([await list(A), await list(B)], [[], [">Alpha"]]);
await no(/permission denied/, () => as(B, "select * from public.friend_requests"));
ok("refus discret, que ni relance ni annulation ne contournent");
await q("update friend_requests set refused_at=now()-interval '8 days'");
await ask(B, A);
assert.deepEqual(await list(A), ["<Beta"]);
await as(B, "select cancel_request($1)", [A]);
assert.deepEqual(await list(A), []);
await no(/plus en attente/, () => answer(A, B, true));
ok("nouvelle demande possible après sept jours, annulation effective");
await ask(B, A); await answer(A, B, false);
assert.equal((await ask(A, B)).allied, true);
assert.ok(await friends(A, B));
ok("changer d'avis : ouvrir le lien de l'autre vaut accord");
await as(A, "select remove_friend($1)", [B]);
await ask(A, B);
assert.equal((await ask(B, A)).allied, true);
assert.equal((await q("select 1 from friend_requests")).length, 1);
ok("demandes croisées : alliés tout de suite");

// Blocage
await as(A, "select block_player($1)", [B]);
await no(/plus valable/, () => ask(B, A));
await no(/plus valable/, () => ask(A, B));
await q("update friend_requests set status='attente'");
for (const [u, v] of [[A, B], [B, A]]) await no(/plus en attente/, () => answer(u, v, true));
assert.equal(await friends(A, B), false);
await as(A, "select unblock_player($1)", [B]);
await q("delete from friend_requests");
ok("aucune demande entre joueurs bloqués");
await as(D, "select accept_invite($1)", [await code(A)]);
assert.deepEqual(await list(A), []);
await onboard(D, "Delta");
assert.deepEqual(await list(A), ["<Delta"]);
ok("une demande n'apparaît qu'une fois l'inscription finie");
await q("delete from friend_requests");

// Notifications
const utc = (await q("select extract(hour from now() at time zone 'UTC')::int h"))[0].h;
let shift = 14 - utc; if (shift < -12) shift += 24; if (shift > 12) shift -= 24;
await q("update profiles set timezone=$1", [`Etc/GMT${shift > 0 ? "-" : "+"}${Math.abs(shift)}`]);
for (const u of [A, B]) {
  await as(u, "select save_push($1,$2,$3)", ["https://fcm.googleapis.com/fcm/send/" + u, "B".repeat(87), "a".repeat(22)]);
  await as(u, "select * from open_day()");
}
await q("update surprises set done=true");
const claim = async (u) => (await as("", "select * from claim_notifications($1)", [[u]], "service_role"))[0];
await ask(B, A);
let m = await claim(A);
assert.equal(m.topic, "ami"); assert.deepEqual(m.details, { de: ["Beta"], accepte: false });
await as(B, "select cancel_request($1)", [A]); await ask(B, A);
assert.equal(await claim(A), undefined);
assert.equal(await claim(B), undefined);
await answer(A, B, true);
m = await claim(B);
assert.equal(m.topic, "ami"); assert.deepEqual(m.details, { de: ["Alpha"], accepte: true });
assert.equal(await claim(B), undefined);
ok("une notification pour la demande, une pour l'accord, sans répétition");
await q("delete from notifications"); await q("delete from friendships"); await q("delete from friend_requests");
await as(A, "select save_notification_settings(true,true,true,false,22::smallint,7::smallint)");
await ask(B, A);
assert.equal(await claim(A), undefined);
await as(A, "select save_notification_settings(true,true,true,true,22::smallint,7::smallint)");
await answer(A, B, false);
assert.equal(await claim(B), undefined);
ok("réglage respecté, refus jamais annoncé");
await no(/permission denied/, () => as(A, "select private.become_friends($1,$2)", [A, B]));
await q("delete from profiles where id=$1", [B]);
assert.equal((await q("select 1 from friend_requests")).length, 0);
done();

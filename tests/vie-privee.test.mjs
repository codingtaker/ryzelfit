// Vie privée : retirer une preuve, bloquer un joueur, effacer un compte.
import assert from "node:assert/strict";
import { openBase, files, id, ok, refuse as no, done } from "./base.mjs";
const { db, migrate, as } = await openBase();
await migrate(files);
const [A, B, C] = ["a", "b", "c"].map(id);
const q = async (s, p = []) => (await db.query(s, p)).rows;
for (const u of [A, B, C]) await q("insert into auth.users values ($1)", [u]);
for (const [u, n] of [[A, "Alpha"], [B, "Beta"], [C, "Gamma"]])
  await as(u, `select complete_onboarding($1,'debutant','UTC','forme','aucun',5::smallint,'')`, [n]);
const code = async (u) => (await as(u, "select code from invites"))[0].code;
const join = async (u, host) => {
  const [{ allied }] = await as(u, "select allied from accept_invite($1)", [await code(host)]);
  if (!allied) await as(host, "select answer_request($1,true)", [u]);
};
await join(B, A); await join(C, A); await join(C, B);
// Hors bonus du premier allié, vérifié dans solo.test.mjs.
const xp = async (u) => (await q("select xp - (select coalesce(sum(amount), 0)::int from xp_events where user_id = $1 and reason = 'allie') as xp from profiles where id=$1", [u]))[0].xp;
const one = async (table, i) => (await q(`select * from ${table} where id=$1`, [i]))[0];
const upload = async (u, target) => {
  const path = `${u}/${target}/${crypto.randomUUID()}.webm`;
  await as(u, "insert into storage.objects(bucket_id,name) values('preuves',$1)", [path]);
  return path;
};
const sees = async (u, path) => (await as(u, "select 1 from storage.objects where name=$1", [path])).length === 1;
const quest = async (u, by = u) => (await q(`insert into quests(user_id,created_by,source,title,sets,target,unit,xp,quest_date)
  values($1,$2,$3::quete_source,'Test',1,10,'reps',10,private.today($1)) returning id`, [u, by, u === by ? "perso" : "ami"]))[0].id;
const film = async (u, to, quete) => {
  const target = quete ?? (await quest(u));
  const path = await upload(u, target);
  const [p] = await as(u, "select submit_proof($1,$2,20,$3) id", [target, path, to]);
  return { id: p.id, path, quest: target };
};
const versus = async (u, to) => {
  const [v] = await as(u, "select propose_versus($1,'pompes','brut',1::smallint,'') id", [to]);
  await as(to, "select answer_versus($1,true)", [v.id]);
  return v.id;
};
const filmVersus = async (u, v, n = 10) => {
  const path = await upload(u, v);
  return { path, id: (await as(u, "select submit_versus_proof($1,$2,$3) id", [v, path, n]))[0].id };
};
const raid = async (u, allies) => {
  const [r] = await as(u, "select create_raid($1,'golem',5::smallint) id", [allies]);
  for (const a of allies) await as(a, "select answer_raid($1,true)", [r.id]);
  return r.id;
};
const drop = (u, p, v = false) => as(u, "select withdraw_proof($1,$2) path", [p, v]);
const reviewed = (u, p) => as(u, "select review_proof($1,true,null)", [p]);

// Retirer une preuve
let p = await film(A, B);
assert.ok(await sees(B, p.path));
await no(/déjà effacée/, () => drop(B, p.id));
await no(/déjà effacée/, () => drop(C, p.id));
assert.equal((await drop(A, p.id))[0].path, p.path);
assert.equal((await one("quests", p.quest)).status, "a_faire");
assert.ok(!(await sees(B, p.path)));
await no(/déjà été jugée/, () => reviewed(B, p.id));
await q("update proofs set created_at=now()-interval '2 days' where id=$1", [p.id]);
await as("", "select settle_expired_proofs()", [], "service_role");
assert.equal(await xp(A), 0);
ok("preuve retirée : invisible, jamais validée, sans XP");
p = await film(A, B, p.quest);
await drop(A, p.id);
assert.equal((await one("quests", p.quest)).status, "refusee");
const extra = await upload(A, p.quest);
await no(/deux essais/, () => as(A, "select submit_proof($1,$2,20,$3)", [p.quest, extra, B]));
ok("retirer ne donne pas d'essai en plus");
p = await film(A, B);
await reviewed(B, p.id);
await drop(A, p.id);
assert.equal((await one("proofs", p.id)).status, "validee");
assert.equal(await xp(A), 10);
await q("update proofs set purged_at=now() where id=$1", [p.id]);
await no(/déjà effacée/, () => drop(A, p.id));
ok("preuve jugée : la vidéo part, le résultat et l'XP restent");
let v = await versus(A, B);
let vp = await filmVersus(A, v);
assert.ok(await sees(B, vp.path));
await drop(A, vp.id, true);
assert.ok(!(await sees(B, vp.path)));
await no(/déjà été jugée/, () => as(B, "select review_versus_proof($1,true,null)", [vp.id]));
await filmVersus(B, v, 5).then((x) => as(A, "select review_versus_proof($1,true,null)", [x.id]));
vp = await filmVersus(A, v);
await q("update challenges set ends_at=now() where id=$1", [v]);
await drop(A, vp.id, true);
assert.equal((await one("challenges", v)).winner_id, B);
ok("versus : la preuve retirée ne compte pas et ne bloque pas le résultat");

// Bloquer
await no(/plus ton allié/, () => as(A, "select block_player($1)", [A]));
await no(/permission denied/, () => as(A, "insert into blocks values ($1,$2,'x')", [A, B]));
const mine = await film(A, B), judged = await film(A, B);
await reviewed(B, judged.id);
v = await versus(B, A);
const mineV = await filmVersus(A, v);
const r = await raid(A, [B, C]);
const before = await one("raids", r);
const theirs = await film(B, A);
const hit = await film(A, C); await reviewed(C, hit.id);
const hitC = await film(C, A); await reviewed(A, hitC.id);
assert.equal((await one("raids", r)).damage, 40);
const sent = await quest(A, B);
const [xa, xb] = [await xp(A), await xp(B)];
await as(A, "select block_player($1)", [B]);
assert.equal((await one("proofs", mine.id)).status, "retiree");
assert.equal((await one("challenge_proofs", mineV.id)).status, "retiree");
assert.equal(await xp(A), xa);
assert.equal((await one("proofs", theirs.id)).status, "validee");
assert.equal(await xp(B), xb + 10);
ok("mes preuves retirées sans XP, les siennes acceptées");
for (const x of [mine, judged, mineV]) assert.ok(!(await sees(B, x.path)));
assert.ok(!(await sees(A, theirs.path)));
ok("plus aucune vidéo visible entre les deux, même déjà jugée");
assert.equal((await one("challenges", v)).status, "annule");
assert.equal(await one("quests", sent), undefined);
const after = await one("raids", r);
assert.equal(after.status, "en_cours");
assert.equal(after.hp, before.hp - 55 * 4);
assert.equal(after.damage, 40, "20 de C et 20 de B, sans ceux de A");
assert.equal((await as(A, "select 1 from raids where id=$1", [r])).length, 0);
ok("versus annulé, quête reçue retirée, raid ajusté sans moi");
assert.equal((await as(A, "select username from blocks"))[0].username, "Beta");
assert.equal((await as(B, "select 1 from blocks")).length, 0);
assert.equal((await as(B, "select 1 from profiles where id=$1", [A])).length, 0);
for (const [u, host] of [[B, A], [A, B]]) {
  assert.equal((await as(u, "select peek_invite($1) n", [await code(host)]))[0].n, null);
  await no(/plus valable/, () => join(u, host));
}
assert.equal((await as("", "select peek_invite($1) n", [await code(A)], "anon"))[0].n, "Alpha");
ok("liens d'invitation sans effet dans les deux sens, blocage discret");
await no(/plus ton allié/, () => as(B, "select block_player($1)", [A]));
await as(B, "select unblock_player($1)", [A]);
await no(/plus valable/, () => join(B, A));
await as(A, "select unblock_player($1)", [B]);
await join(B, A);
ok("débloquer rouvre l'invitation, seul l'auteur le peut");

// Un versus déjà fini garde son vainqueur malgré le blocage
v = await versus(A, B);
await filmVersus(B, v, 30);
await q("update challenges set ends_at=now() where id=$1", [v]);
await as(A, "select block_player($1)", [B]);
assert.equal((await one("challenges", v)).winner_id, B);
ok("bloquer n'efface pas une défaite");
await as(A, "select unblock_player($1)", [B]);
await join(B, A);

// Effacer un compte
await q("update raids set status='annule'");
const kept = await film(B, A); await reviewed(A, kept.id);
const waiting = await film(B, A), own = await film(A, B);
v = await versus(A, B);
const waitingV = await filmVersus(B, v);
const r2 = await raid(A, [B, C]);
const waiting2 = await film(B, A);
const past = (await q("select id from challenges where status='termine' and created_by=$1 limit 1", [A]))[0].id;
const b1 = await xp(B);
await q("delete from auth.users where id=$1", [A]);
for (const t of ["profiles where id", "proofs where user_id", "quests where user_id", "xp_events where user_id", "blocks where blocker", "challenge_members where user_id", "raid_members where user_id", "invites where user_id"])
  assert.equal((await q(`select 1 from ${t}=$1`, [A])).length, 0, t);
ok("toutes les données du joueur sont parties");
assert.equal((await one("proofs", kept.id)).status, "validee");
assert.equal((await one("proofs", kept.id)).reviewer_id, null);
for (const x of [waiting, waiting2]) assert.equal((await one("proofs", x.id)).status, "validee");
assert.equal((await one("challenge_proofs", waitingV.id)).status, "validee");
assert.equal(await xp(B), b1 + 20);
assert.equal((await one("challenges", v)).status, "annule");
assert.equal((await one("challenges", past)).created_by, null);
ok("l'historique des alliés reste, leurs vidéos en attente sont acceptées");
const left = await one("raids", r2);
assert.equal(left.status, "en_cours");
assert.equal(left.hp, 55 * 2 * 4);
assert.equal(left.damage, 20, "seule la vidéo de B filmée pendant le raid");
ok("le raid continue à deux");
const trash = (await q("select path from video_trash")).map((x) => x.path);
assert.ok(trash.includes(own.path) && !trash.includes(waiting.path) && !trash.includes(p.path));
await no(/permission denied/, () => as(B, "select 1 from video_trash"));
ok("ses vidéos sont listées pour la tâche de nuit");
await q("delete from auth.users");
assert.equal((await q("select 1 from profiles")).length, 0);
ok("tous les comptes effaçables");
done();

// Finitions : reprise d'un envoi coupé, emblème, fichiers de la page hors ligne.
import assert from "node:assert/strict";
import fs from "node:fs";
import { openBase, files, id, ok, refuse as no, done } from "./base.mjs";
const { db, migrate, as } = await openBase();
const LAST = "20261225000009_finitions.sql";
await migrate(files.filter((f) => f < LAST));
const [A, B, C] = ["a", "b", "c"].map(id);
const q = async (s, p = []) => (await db.query(s, p)).rows;
for (const u of [A, B, C]) await q("insert into auth.users values ($1)", [u]);
for (const [u, n] of [[A, "Alpha"], [B, "Beta"], [C, "Gamma"]])
  await as(u, `select complete_onboarding($1,'debutant','UTC','forme','aucun',5::smallint,'')`, [n]);
const [{ code }] = await as(A, "select code from invites");
await as(B, "select accept_invite($1)", [code]);
await migrate(files.filter((f) => f >= LAST));
assert.equal((await as(A, "select avatar from profiles where id=$1", [A]))[0].avatar, "flamme-braise");
ok("migration sur une base déjà remplie : emblème par défaut");

const upload = async (u, target) => {
  const path = `${u}/${target}/${crypto.randomUUID()}.webm`;
  await as(u, "insert into storage.objects(bucket_id,name) values('preuves',$1)", [path]);
  return path;
};
const [{ id: quest }] = await q(`insert into quests(user_id,source,title,sets,target,unit,xp,quest_date)
  values($1,'perso','Test',1,10,'reps',10,private.today($1)) returning id`, [A]);
const send = async (u, path) => (await as(u, "select submit_proof($1,$2,20,$3) id", [quest, path, B]))[0].id;
const path = await upload(A, quest);
const first = await send(A, path);
assert.equal(await send(A, path), first);
assert.equal((await q("select 1 from proofs")).length, 1);
ok("même vidéo renvoyée : une seule preuve");
await as(B, "select review_proof($1,true,null)", [first]);
assert.equal(await send(A, path), first);
assert.equal((await q("select status from quests where id=$1", [quest]))[0].status, "validee");
assert.equal((await q("select xp from profiles where id=$1", [A]))[0].xp, 10);
ok("renvoi après le jugement : résultat et XP inchangés");
const other = await upload(A, quest);
await no(/déjà envoyée/, () => send(A, other));
await no(/introuvable/, () => send(B, path));

const [{ id: v }] = await as(A, "select propose_versus($1,'pompes','brut',1::smallint,'') id", [B]);
await as(B, "select answer_versus($1,true)", [v]);
const film = await upload(A, v);
const sendVersus = async (u, p) => (await as(u, "select submit_versus_proof($1,$2,10) id", [v, p]))[0].id;
const once = await sendVersus(A, film);
assert.equal(await sendVersus(A, film), once);
await q("update challenges set ends_at=now()-interval '1 minute' where id=$1", [v]);
assert.equal(await sendVersus(A, film), once);
assert.equal((await q("select 1 from challenge_proofs")).length, 1);
ok("versus : renvoi sans doublon, même après la fin");
const late = await upload(A, v);
await no(/terminé/, () => sendVersus(A, late));
await no(/introuvable/, () => sendVersus(C, film));

await as(A, "select set_avatar('loup-braise')").then(() => assert.fail("emblème inconnu accepté"), (e) => assert.equal(e.code, "23514"));
await as(A, "select set_avatar('epee-ciel')");
assert.equal((await as(B, "select avatar from profiles where id=$1", [A]))[0].avatar, "epee-ciel");
assert.equal((await as(B, "select avatar from profiles where id=$1", [B]))[0].avatar, "flamme-braise");
ok("emblème choisi, visible par l'allié, sans toucher aux autres");
await no(/permission denied/, () => as(A, "update profiles set avatar='lune-ciel'"));
await no(/permission denied/, () => as("", "select set_avatar('lune-ciel')", [], "anon"));

// Les listes de l'écran et de la base doivent rester les mêmes.
const game = fs.readFileSync(new URL("../lib/game.ts", import.meta.url), "utf8");
const list = (name) => [...game.match(new RegExp(`${name} = \\[([\\s\\S]*?)\\];`))[1].matchAll(/id: "(\w+)"/g)].map((m) => m[1]);
for (const m of list("AVATAR_MARKS")) for (const c of list("AVATAR_COLORS")) await as(A, "select set_avatar($1)", [`${m}-${c}`]);
ok("tous les emblèmes proposés sont acceptés");
done();

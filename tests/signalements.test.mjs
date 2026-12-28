// Signaler un joueur ou une vidéo.
import assert from "node:assert/strict";
import { openBase, files, id, ok, refuse as no, done } from "./base.mjs";
const { db, migrate, as } = await openBase();
await migrate(files);
const [A, B, C] = ["a", "b", "c"].map(id);
const q = async (s, p = []) => (await db.query(s, p)).rows;
for (const u of [A, B, C]) await q("insert into auth.users values ($1)", [u]);
for (const [u, n] of [[A, "Alpha"], [B, "Beta"], [C, "Gamma"]])
  await as(u, `select complete_onboarding($1,'debutant','UTC','forme','aucun',5::smallint,'')`, [n]);
await q("insert into friendships values ($1,$2)", [A, B]);
const report = async (u, player, proof = null, reason = "autre", details = "  Test ") =>
  (await as(u, "select * from report_player($1,$2,$3,$4)", [player, reason, details, proof]))[0];

const r = await report(A, B);
assert.equal(r.source, null);
const [row] = await q("select * from reports where id=$1", [r.report]);
assert.deepEqual([row.reporter, row.reported, row.reported_name, row.details], [A, B, "Beta", "Test"]);
ok("signaler un allié");
await no(/plus ton allié/, () => report(A, C));
await no(/plus ton allié/, () => report(A, null));
await no(/reason_check/, () => report(A, B, null, "nimporte"));
await no(/details_check/, () => report(A, B, null, "autre", "x".repeat(301)));
await no(/permission denied/, () => as(B, "select * from reports"));
await no(/permission denied/, () => as("", "select report_player($1,'autre','')", [B], "anon"));

const [{ id: quest }] = await q(`insert into quests(user_id,source,title,sets,target,unit,xp,quest_date)
  values($1,'perso','Test',1,10,'reps',10,private.today($1)) returning id`, [B]);
const path = `${B}/${quest}/${crypto.randomUUID()}.webm`;
await as(B, "insert into storage.objects(bucket_id,name) values('preuves',$1)", [path]);
const [{ id: proof }] = await as(B, "select submit_proof($1,$2,20,$3) id", [quest, path, A]);
const v = await report(A, C, proof, "nudite");
assert.equal(v.source, path);
assert.equal((await q("select reported from reports where id=$1", [v.report]))[0].reported, B);
await no(/plus disponible/, () => report(C, B, proof));
await no(/plus disponible/, () => report(B, A, proof));
ok("signaler une vidéo reçue vise toujours son auteur");
await as(B, "select withdraw_proof($1,false)", [proof]);
await no(/plus disponible/, () => report(A, B, proof));
await q("insert into storage.objects(bucket_id,name) values('preuves',$1)", [`signalements/${v.report}.webm`]);
for (const u of [A, B]) assert.equal((await as(u, "select 1 from storage.objects where name like 'signalements/%'")).length, 0);
ok("copie gardée hors de portée des joueurs");
for (let i = 2; i < 10; i++) await report(A, B);
await no(/dix signalements/, () => report(A, B));
await q("delete from profiles where id=$1", [B]);
const [kept] = await q("select reported, reported_name from reports where id=$1", [v.report]);
assert.deepEqual([kept.reported, kept.reported_name], [null, "Beta"]);
ok("limite par jour, trace gardée après un effacement de compte");
done();

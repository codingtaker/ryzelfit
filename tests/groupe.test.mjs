// Preuve envoyée à plusieurs alliés : accord de tous, refus, départs, défi, droits.
import assert from "node:assert/strict";
import { openBase, files, id, ok, refuse as no, done } from "./base.mjs";
const { db, migrate, as } = await openBase();
await migrate(files);
const [A, B, C, D, E] = ["a", "b", "c", "d", "e"].map(id);
const q = async (s, p = []) => (await db.query(s, p)).rows;
for (const u of [A, B, C, D, E]) await q("insert into auth.users values ($1)", [u]);
for (const [u, n] of [[A, "Alpha"], [B, "Beta"], [C, "Gamma"], [D, "Delta"], [E, "Epsilon"]])
  await as(u, `select complete_onboarding($1,'debutant','UTC','forme','aucun',5::smallint,'')`, [n]);
const ally = () => q("insert into friendships values ($1,$2),($1,$3),($1,$4) on conflict do nothing", [A, B, C, D]);
await ally();
let k = 0;
const quest = async (title = "Squats") => (await q(`insert into quests(user_id,source,title,sets,target,unit,xp,quest_date,exercise_id) values($1,'perso',$2,2,10,'reps',10,private.today($1),'squats') returning id`, [A, title]))[0].id;
const store = async (target) => { const path = `${A}/${target}/${k++}.webm`; await as(A, "insert into storage.objects(bucket_id,name) values('preuves',$1)", [path]); return path; };
const post = async (target, path, judges, challenge = false) => (await as(A, "select submit_group_proof($1,$2,20,$3,$4) id", [target, path, judges, challenge]))[0].id;
const send = async (judges, challenge, title) => { const target = await quest(title); const path = await store(target); return { target, path, id: await post(target, path, judges, challenge) }; };
const vote = (u, p, yes, r = null) => as(u, "select review_proof($1,$2,$3)", [p.id, yes, r]);
const state = async (p) => (await q("select status::text s from proofs where id=$1", [p.id]))[0].s;
const xp = async () => (await q("select xp from profiles where id=$1", [A]))[0].xp;
const inbox = async (u) => (await as(u, "select * from my_reviews()")).map((r) => r.id);

// Accord de tous
let p = await send([B, C, D, B]);
assert.deepEqual(await as(A, "select judges, yes from my_votes()"), [{ judges: 3, yes: 0 }]);
for (const u of [B, C, D]) assert.deepEqual(await inbox(u), [p.id]);
const before = await xp();
await vote(B, p, true, "🔥"); await vote(C, p, true);
assert.equal(await state(p), "en_attente"); assert.equal(await xp(), before);
assert.deepEqual(await as(A, "select judges, yes from my_votes()"), [{ judges: 3, yes: 2 }]);
assert.deepEqual(await inbox(B), []);
assert.equal((await as(D, "select review_count() n"))[0].n, 1);
await no(/déjà été jugée/, () => vote(B, p, false));
await vote(D, p, true);
assert.equal(await state(p), "validee"); assert.equal(await xp(), before + 10);
assert.equal((await q("select reaction from proofs where id=$1", [p.id]))[0].reaction, "🔥");
ok("validée quand tous ont validé, XP une seule fois");

// Un seul refus, puis second essai
p = await send([B, C]);
await vote(B, p, false);
assert.equal(await state(p), "refusee");
await no(/déjà été jugée/, () => vote(C, p, true));
assert.deepEqual(await inbox(C), []);
const again = { id: await post(p.target, await store(p.target), [C]) };
await vote(C, again, true);
assert.equal(await state(again), "validee");
ok("un refus suffit, le second essai peut viser un autre groupe");

// Droits
p = await send([B, C]);
await no(/déjà été jugée/, () => vote(D, p, true));
await no(/déjà été jugée/, () => vote(A, p, true));
const sees = async (u) => [(await as(u, "select 1 from proofs where id=$1", [p.id])).length, (await as(u, "select 1 from storage.objects where name=$1", [p.path])).length, (await as(u, "select 1 from proof_judges where proof_id=$1", [p.id])).length];
assert.deepEqual(await sees(B), [1, 1, 2]); assert.deepEqual(await sees(C), [1, 1, 2]); assert.deepEqual(await sees(A), [1, 1, 2]);
assert.deepEqual(await sees(D), [0, 0, 0]); assert.deepEqual(await sees(E), [0, 0, 0]);
ok("chaque juge voit la vidéo, personne d'autre");
await no(/permission denied/, () => as(B, "update proof_judges set vote=true"));
await no(/permission denied/, () => as(B, "select private.drop_judge($1,$2,true)", [p.id, C]));
await no(/permission denied/, () => as("", "select submit_group_proof($1,'x',1,$2,false)", [p.target, [B]], "anon"));
await as(C, "select * from report_player(null,'autre','',$1,false)", [p.id]);
await no(/plus disponible/, () => as(D, "select * from report_player(null,'autre','',$1,false)", [p.id]));
ok("chaque juge peut signaler");

// Bloquer un juge : les autres décident ; seul, la preuve est retirée
await as(A, "select block_player($1)", [B]);
assert.equal(await state(p), "en_attente");
assert.deepEqual(await sees(B), [0, 0, 0]);
await vote(C, p, true);
assert.equal(await state(p), "validee");
p = await send([C]);
await as(A, "select block_player($1)", [C]);
assert.equal(await state(p), "retiree");
await q("delete from blocks"); await ally();
p = await send([B, C]);
await vote(B, p, true); await as(C, "select block_player($1)", [A]);
assert.equal(await state(p), "validee");
await q("delete from blocks"); await ally();
ok("blocage : le groupe continue sans le joueur parti");

// Silence de 24 heures
p = await send([B, C]);
await vote(B, p, true);
await q("update proofs set created_at=now()-interval '25 hours' where id=$1", [p.id]);
await as("", "select settle_expired_proofs()", [], "service_role");
assert.equal(await state(p), "validee");
ok("sans réponse sous 24 heures, acceptée");

// Anciens alliés et saisies
await q("delete from quests where user_id=$1 and source='perso'", [A]);
let target = await quest(), path = await store(target);
for (const list of [[], [E], [A]]) await no(/Choisis un ami/, () => post(target, path, list));
const one = await post(target, path, [E, B]);
assert.deepEqual((await q("select user_id from proof_judges where proof_id=$1", [one])).map((r) => r.user_id), [B]);
ok("un joueur qui n'est pas allié est écarté sans bloquer l'envoi");

// Défi
p = await send([B, C], true, "Pompes du soir");
const dare = (u) => q("select title, sets, target, source::text, created_by, exercise_id, status::text from quests where user_id=$1 and source='ami'", [u]);
assert.deepEqual(await dare(B), [{ title: "Pompes du soir", sets: 2, target: 10, source: "ami", created_by: A, exercise_id: "squats", status: "a_faire" }]);
assert.equal((await dare(C)).length, 1); assert.equal((await dare(D)).length, 0);
assert.equal(await post(p.target, p.path, [B, C, D], true), p.id);
assert.equal((await dare(B)).length, 1);
assert.equal((await q("select 1 from proof_judges where proof_id=$1", [p.id])).length, 2);
ok("défi : même quête pour les juges, sans doublon après une coupure");
for (let i = 0; i < 5; i++) await q(`insert into quests(user_id,source,title,sets,target,unit,xp,quest_date) values($1,'perso','Test',1,1,'reps',10,private.today($1))`, [D]);
p = await send([D], true);
assert.equal((await dare(D)).length, 0); assert.equal(await state(p), "en_attente");
ok("journée pleine : la preuve part, sans quête en plus");

// Compte effacé
await q("delete from quests where user_id=$1 and source='perso'", [A]);
p = await send([B, C]); const alone = await send([B]);
await q("delete from profiles where id=$1", [B]);
assert.equal(await state(p), "en_attente"); assert.equal(await state(alone), "validee");
await vote(C, p, true);
assert.equal(await state(p), "validee");
ok("compte effacé : son avis n'est plus attendu");

// Notification à chaque juge qui n'a pas répondu
p = await send([C, D]); await vote(C, p, true);
await q("update profiles set timezone='UTC'");
for (const u of [C, D]) await as(u, "select save_push($1,$2,$3)", ["https://fcm.googleapis.com/fcm/send/" + u, "B".repeat(87), "a".repeat(22)]);
const hour = (await q("select extract(hour from now())::int h"))[0].h, shift = 13 - hour;
await q("update profiles set timezone=$1", [`Etc/GMT${shift > 0 ? "-" : "+"}${Math.abs(shift)}`]);
await q("delete from quests where source::text in ('ami','surprise')");
const told = await as("", "select * from claim_notifications(null)", [], "service_role");
assert.deepEqual(told.filter((m) => m.topic === "preuve").map((m) => m.player), [D]);
ok("seuls les juges attendus sont prévenus");
done();

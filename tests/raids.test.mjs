// Règles des raids : équipe, points, plafond, victoire, défaite, XP.
import assert from "node:assert/strict";
import { openBase, files, id, ok, refuse as no, done } from "./base.mjs";
const { db, migrate, as } = await openBase();
await migrate(files);
const [A, B, C, D] = ["a", "b", "c", "d"].map(id);
const q = async (s, p = []) => (await db.query(s, p)).rows;
for (const u of [A, B, C, D]) await q("insert into auth.users values ($1)", [u]);
for (const [u, n, l] of [[A, "Alpha", "debutant"], [B, "Beta", "avance"], [C, "Gamma", "intermediaire"], [D, "Delta", "debutant"]])
  await as(u, `select complete_onboarding($1,$2,'UTC','forme','aucun',5::smallint,'')`, [n, l]);
await q("insert into friendships values ($1,$2),($1,$3)", [A, B, C]);
const make = async (u, allies, boss = "golem", days = 5) => (await as(u, "select create_raid($1,$2,$3::smallint) id", [allies, boss, days]))[0].id;
const answer = (u, r, yes = true) => as(u, "select answer_raid($1,$2)", [r, yes]);
const raid = async (r) => (await q("select * from raids where id=$1", [r]))[0];
const member = async (r, u) => (await q("select * from raid_members where raid_id=$1 and user_id=$2", [r, u]))[0];
const xp = async (u) => (await q("select xp from profiles where id=$1", [u]))[0].xp;
/** Une quête filmée ; en attente du verdict si judge vaut false. */
const film = async (u, n, { unit = "reps", judge = true, ago = "0", to = u === A ? B : A } = {}) => {
  const [x] = await q(`insert into quests(user_id,source,title,sets,target,unit,xp,quest_date,status) values($1,'perso','Test',1,10,$2::unite,10,private.today($1),'en_attente') returning id`, [u, unit]);
  const [p] = await q(`insert into proofs(quest_id,user_id,reviewer_id,attempt,path,reported,gesture,created_at) values($1,$2,$3,1,gen_random_uuid()::text,$4,'x',now()-$5::interval) returning id`, [x.id, u, to, n, ago]);
  if (judge) await as(to, "select review_proof($1,true,null)", [p.id]);
  return p.id;
};

// Création et droits
await no(/entre un et quatre/, () => make(A, []));
await no(/que tes alliés/, () => make(A, [B, D]));
await no(/que tes alliés/, () => make(A, [A]));
await no(/Choisis un boss/, () => make(A, [B], "dragon"));
await no(/3, 5 ou 7/, () => make(A, [B], "golem", 4));
let r = await make(A, [B, C, B]);
assert.equal((await q("select count(*)::int n from raid_members where raid_id=$1", [r]))[0].n, 3);
await no(/déjà un raid/, () => make(A, [B]));
for (const t of ["raids", "raid_members", "raid_hits"]) assert.equal((await as(D, `select 1 from ${t}`)).length, 0);
await no(/permission denied/, () => as(A, "update raids set damage=9999"));
await no(/permission denied/, () => as(A, "select private.strike($1,now(),'reps',500,'x')", [A]));
assert.deepEqual((await as(B, "select username from raid_members order by username")).map((x) => x.username), ["Alpha", "Beta", "Gamma"]);
ok("équipe visible de ses membres, fermée aux autres");
await no(/plus ta réponse/, () => answer(D, r));
await no(/déjà un raid/, () => answer(A, r));
await no(/au moins un allié/, () => as(A, "select launch_raid($1)", [r]));
await no(/plus être lancé/, () => as(B, "select launch_raid($1)", [r]));
await film(A, 30);
assert.equal((await raid(r)).damage, 0);
ok("rien ne compte avant le départ");

// Départ
await answer(B, r);
assert.equal((await raid(r)).status, "recrute");
await no(/déjà un raid/, () => make(B, [A]));
await answer(C, r, false);
let x = await raid(r);
assert.equal(x.status, "en_cours");
assert.equal(x.hp, (55 + 230) * 4);
assert.equal(x.ends_at - x.starts_at, 5 * 864e5);
ok("départ quand tous ont répondu, boss à la mesure des présents");
await no(/plus être annulé/, () => as(A, "select cancel_raid($1)", [r]));

// Points
const dmg = async (u) => (await member(r, u)).damage;
await film(A, 20);
assert.equal(await dmg(A), 20);
await film(A, 31, { unit: "secondes" });
assert.equal(await dmg(A), 35);
await film(A, 10, { unit: "minutes" });
assert.equal(await dmg(A), 55);
ok("répétitions, secondes et minutes");
await film(A, 5, { ago: "1 hour" });
assert.equal(await dmg(A), 55);
ok("une vidéo d'avant le départ ne compte pas");
const waiting = await film(A, 5, { judge: false });
assert.equal(await dmg(A), 55);
await as(B, "select review_proof($1,false,null)", [waiting]);
assert.equal(await dmg(A), 55);
ok("ni preuve en attente, ni preuve refusée");
await film(A, 10000);
assert.equal(await dmg(A), 165);
await film(A, 50);
assert.equal(await dmg(A), 165);
ok("plafond de trois journées types par jour");
await film(C, 40);
assert.equal((await raid(r)).damage, 165);
ok("celui qui a refusé ne frappe pas");
const [v] = await as(A, "select propose_versus($1,'pompes','brut',1::smallint,'') id", [B]);
await as(B, "select answer_versus($1,true)", [v.id]);
const path = `${B}/${v.id}/a.webm`;
await as(B, "insert into storage.objects(bucket_id,name) values('preuves',$1)", [path]);
const [vp] = await as(B, "select submit_versus_proof($1,$2,90) id", [v.id, path]);
await as(A, "select review_versus_proof($1,true,null)", [vp.id]);
assert.equal(await dmg(B), 90);
ok("un versus frappe aussi le boss");

// Victoire
await q("update raids set hp=300 where id=$1", [r]);
const before = [await xp(A), await xp(B), await xp(C)];
await film(B, 60);
x = await raid(r);
assert.equal(x.status, "gagne");
assert.deepEqual([(await xp(A)) - before[0], (await xp(B)) - before[1], (await xp(C)) - before[2]], [100, 110, 0]);
ok("le boss tombe : 100 XP par équipier, une seule fois");
await film(B, 60);
assert.equal((await raid(r)).damage, x.damage);
await no(/vient de vaincre/, () => make(A, [C]));
await q("update raids set ends_at=now()-interval '1 minute' where id=$1", [r]);
ok("pas de nouveau raid avant la fin prévue");

// Défaite, avec une dernière vidéo qui attend son verdict ; un équipier sans effort ne gagne rien
r = await make(A, [B, C], "loup", 3);
await answer(B, r);
await as(A, "select launch_raid($1)", [r]);
await no(/plus ta réponse/, () => answer(C, r));
assert.equal((await raid(r)).hp, Math.round((55 + 230) * 3 * 0.7));
ok("départ sans attendre les retardataires");
const last = await film(A, 10, { judge: false });
await q("update raids set starts_at=now()-interval '3 days', ends_at=now() where id=$1", [r]);
await q("update proofs set created_at=now()-interval '1 hour' where id=$1", [last]);
await as(A, "select refresh_raids()");
assert.equal((await raid(r)).status, "en_cours");
await q("update raids set hp=10 where id=$1", [r]);
const b0 = await xp(B);
await as(B, "select review_proof($1,true,null)", [last]);
assert.equal((await raid(r)).status, "gagne");
assert.equal(await xp(B), b0);
ok("vidéo filmée à temps, jugée après la fin ; rien pour qui n'a pas frappé");
r = await make(A, [B]);
await answer(B, r);
await q("update raids set starts_at=now()-interval '6 days', ends_at=now()-interval '1 day' where id=$1", [r]);
await as("", "select settle_expired_proofs()", [], "service_role");
assert.equal((await raid(r)).status, "perdu");
ok("défaite réglée par la tâche de nuit");

// Appels sans réponse
r = await make(A, [B]);
await answer(B, r, false);
assert.equal((await raid(r)).status, "annule");
r = await make(A, [B, C]);
await answer(B, r);
await q("update raids set created_at=now()-interval '49 hours' where id=$1", [r]);
await no(/plus ta réponse/, () => answer(C, r));
await as(A, "select refresh_raids()");
assert.equal((await raid(r)).status, "en_cours");
ok("après 48 heures, départ avec ceux qui ont accepté");
await q("update raids set status='annule'");
r = await make(A, [B]);
await as(A, "select cancel_raid($1)", [r]);
ok("annulation par le créateur");

// Badge et notification
await as(A, "select claim_badges()");
assert.ok(!(await q("select 1 from user_badges where user_id=$1 and badge='boss_5'", [A])).length);
await q("insert into xp_events(user_id,amount,reason,source_key) select $1,100,'raid',g::text from generate_series(1,3) g", [A]);
await as(A, "select claim_badges()");
assert.equal((await q("select 1 from user_badges where user_id=$1 and badge='boss_5'", [A])).length, 1);
ok("Tueur de boss après cinq victoires");
r = await make(A, [B]);
const hour = (await q("select extract(hour from now() at time zone 'UTC')::int h"))[0].h;
const shift = 15 - hour;
await q("update profiles set timezone=$1", [`Etc/GMT${shift > 0 ? "-" : "+"}${Math.abs(shift)}`]);
await as(B, "select save_push($1,$2,$3)", ["https://fcm.googleapis.com/fcm/send/b", "B".repeat(87), "a".repeat(22)]);
const [m] = await as("", "select * from claim_notifications()", [], "service_role");
assert.equal(m.topic, "defi");
assert.deepEqual(m.details, { de: ["Alpha"], nombre: 1, raid: true });
ok("appel en raid notifié");
await q("delete from auth.users where id=$1", [A]);
assert.equal((await raid(r)).created_by, null);
await q("delete from auth.users");
ok("comptes effacés");
done();

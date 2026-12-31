// Règles des notifications : bon moment, bon sujet, cinq par jour, heures calmes, droits.
import assert from "node:assert/strict";
import { openBase, files, id, ok, refuse as no, done } from "./base.mjs";
const { db, migrate, as } = await openBase();
await migrate(files);
const [A, B, C] = ["a", "b", "c"].map(id);
for (const u of [A, B, C]) await db.query("insert into auth.users values ($1)", [u]);
const q = async (s, p = []) => (await db.query(s, p)).rows;
const svc = (s, p) => as("", s, p, "service_role");
const claim = (users = null) => svc("select * from claim_notifications($1)", [users]);
const KEY = "B".repeat(87), AUTH = "a".repeat(22);
const push = (u, n = u, host = "fcm.googleapis.com/fcm/send/") => as(u, "select save_push($1,$2,$3)", ["https://" + host + n, KEY, AUTH]);
for (const [u, n] of [[A, "Alpha"], [B, "Beta"], [C, "Gamma"]])
  await as(u, `select complete_onboarding($1,'debutant','UTC','forme','aucun',5::smallint,'')`, [n]);
await q("insert into friendships values ($1,$2),($1,$3)", [A, B, C]);

// L'heure est celle du joueur : le fuseau place chacun à l'heure voulue, sans toucher à l'horloge.
const at = async (hour) => {
  const utc = (await q("select extract(hour from now() at time zone 'UTC')::int h"))[0].h;
  let shift = hour - utc; if (shift > 12) shift -= 24; if (shift < -12) shift += 24;
  await q("update profiles set timezone=$1", [`Etc/GMT${shift > 0 ? "-" : "+"}${Math.abs(shift)}`]);
};
const reset = () => q("delete from notifications");
const proof = async (from, to) => {
  const [x] = await q(`insert into quests(user_id,source,title,sets,target,unit,xp,quest_date) values($1,'perso','Squats',1,5,'reps',10,private.today($1)-20) returning id`, [from]);
  return (await q(`insert into proofs(quest_id,user_id,reviewer_id,attempt,path,reported,gesture) values($1,$2,$3,1,gen_random_uuid()::text,5,'x') returning id`, [x.id, from, to]))[0].id;
};

// Appareils et droits
await at(8);
await proof(B, A);
assert.equal((await claim()).length, 0);
ok("sans appareil, rien");
await push(A);
for (const bad of ["evil.example/", "fcm.googleapis.com.evil.example/", "evil.example/fcm.googleapis.com/", "localhost/", "push.apple.com@evil.example/"])
  await assert.rejects(() => push(A, "x", bad), /violates check/);
ok("adresses étrangères refusées");
for (const good of ["updates.push.services.mozilla.com/wpush/v2/", "web.push.apple.com/", "wns2-par02p.notify.windows.com/w/"]) await push(A, "x", good);
ok("Firefox, Safari et Edge acceptés");
for (let i = 0; i < 6; i++) await push(A, "tel" + i);
assert.equal((await as(A, "select endpoint from push_subscriptions")).length, 5);
ok("cinq appareils au maximum");
await no(/permission denied/, () => as(A, "select p256dh from push_subscriptions"));
await no(/permission denied/, () => as(A, "select * from claim_notifications()"));
await no(/permission denied/, () => as(A, "select check_scheduler('x')"));
await no(/permission denied/, () => as(A, "select * from notifications"));
await no(/permission denied/, () => as(A, "select * from private.scheduler"));
await no(/permission denied/, () => as(A, "update notification_settings set flame=false"));
assert.equal((await as(B, "select endpoint from push_subscriptions")).length, 0);
await as(B, "select remove_push($1)", ["https://fcm.googleapis.com/fcm/send/tel5"]);
assert.equal((await as(A, "select endpoint from push_subscriptions")).length, 5);
ok("appareils des autres hors d'atteinte");

// Priorité, regroupement, une seule fois
await proof(C, A);
let m = await claim();
assert.equal(m.length, 1);
assert.equal(m[0].topic, "preuve");
assert.deepEqual(m[0].details, { de: ["Beta", "Gamma"], nombre: 2, versus: false });
ok("deux preuves, un seul message");
m = await claim();
assert.equal(m[0].topic, "quetes");
assert.equal(m[0].details.nombre, 3);
ok("quêtes du matin, avant même d'ouvrir l'application");
assert.equal((await claim()).length, 0);
ok("rien en double");

// Plafond
await proof(B, A);
assert.equal((await claim())[0].topic, "preuve");
await proof(B, A);
assert.equal((await claim()).length, 0);
ok("trois messages en journée");
await reset(); await at(15);
await q("update proofs set status='validee'");
const late = await proof(B, A);
await q("update proofs set created_at=now()-interval '25 hours' where id=$1", [late]);
assert.equal((await claim()).length, 0);
ok("ni preuve jugée, ni preuve expirée, ni quêtes l'après-midi");

// Versus
const [v] = await as(B, `select propose_versus($1,'squats','brut',1::smallint,'') id`, [A]);
m = await claim([A]);
assert.equal(m[0].topic, "defi");
assert.deepEqual(m[0].details, { de: ["Beta"], nombre: 1, raid: false });
await push(B);
assert.ok(!(await claim([B])).some((x) => x.topic === "defi"));
ok("défi reçu, pas défi envoyé");
await as(A, "select answer_versus($1,true)", [v.id]);

// Quête d'un allié : une seule annonce, même sur plusieurs dates
await reset();
const send = async (from, to, title, days) => {
  const [{ dates }] = await q("select array(select (private.today($1)+d)::text from unnest($2::int[]) d) dates", [to, days]);
  return as(from, "select create_quests(array[$1::uuid],$2,3::smallint,10::smallint,'reps','debutant',$3::date[])", [to, title, dates]);
};
await send(A, A, "Pour moi", [0]);
assert.equal((await claim([A])).length, 0);
await send(B, A, "Pompes", [0, 2, 4]);
m = await claim([A]);
assert.equal(m[0].topic, "quete_ami");
assert.deepEqual(m[0].details, { de: ["Beta"], nombre: 1, titre: "Pompes", aujourdhui: true });
assert.equal((await claim([A])).length, 0);
await reset();
await q("update quests set status='validee' where title='Pompes'");
await send(B, A, "Gainage", [3]); await send(C, A, "Fentes", [1]);
await as(A, "select save_notification_settings(true,true,true,false,22::smallint,7::smallint)");
assert.equal((await claim([A])).length, 0);
await as(A, "select save_notification_settings(true,true,true,true,22::smallint,7::smallint)");
m = await claim([A]);
assert.deepEqual(m[0].details, { de: ["Beta", "Gamma"], nombre: 2, titre: "Fentes", aujourdhui: false });
ok("quête d'un allié annoncée une fois, pas la sienne");
await reset();
await q("delete from quests where source='ami' or title='Pour moi'");

// Boss presque vaincu
const [raid] = await q("insert into raids(created_by,boss_id,days,status,hp,damage,starts_at,ends_at) values($1,'golem',3,'en_cours',1000,799,now(),now()+interval '3 days') returning id", [B]);
await q("insert into raid_members(raid_id,user_id,username,answer,daily) values($1,$2,'Beta','accepte',55),($1,$3,'Alpha','accepte',55),($1,$4,'Gamma','refuse',55)", [raid.id, B, A, C]);
await push(C, "telC");
assert.equal((await claim([A])).length, 0);
await q("update raids set damage=881 where id=$1", [raid.id]);
m = await claim([A]);
assert.equal(m[0].topic, "boss");
assert.deepEqual(m[0].details, { boss: "Le Golem de basalte", reste: 12 });
assert.equal((await claim([A])).length, 0);
assert.ok(!(await claim([C])).some((x) => x.topic === "boss"));
ok("boss presque vaincu, une fois, pour l'équipe seulement");
await q("delete from raids"); await q("delete from push_subscriptions where endpoint like '%telC'");

// Fin de saison
await reset();
const season = (u, place, regular, back = 1) => q(`insert into season_results(user_id,month,xp,active_days,place,players,regular)
  values($1,(private.this_month()-make_interval(months=>$4))::date,100,12,$2,3,$3)`, [u, place, regular, back]);
await season(A, 1, true, 2);
assert.equal((await claim([A])).length, 0);
await season(A, null, false);
assert.equal((await claim([A])).length, 0);
await q("delete from season_results"); await season(A, 2, true);
await as(A, "select save_notification_settings(true,true,true,false,22::smallint,7::smallint)");
assert.equal((await claim([A])).length, 0);
await as(A, "select save_notification_settings(true,true,true,true,22::smallint,7::smallint)");
await q("update season_results set seen_at=now()");
assert.equal((await claim([A])).length, 0);
await q("update season_results set seen_at=null, created_at=now()-interval '4 days'");
assert.equal((await claim([A])).length, 0);
await q("update season_results set created_at=now()");
m = await claim([A]);
assert.equal(m[0].topic, "saison");
assert.deepEqual({ ...m[0].details, mois: 0 }, { mois: 0, place: 2, joueurs: 3, regulier: true });
assert.match(m[0].details.mois, /^\d{4}-\d\d-01$/);
assert.equal((await claim([A])).length, 0);
ok("fin de saison : une fois, si utile, récente et pas encore vue");
await q("delete from season_results");

// Heures calmes : le message attend, il n'est pas perdu
await reset();
const waiting = await proof(B, A);
for (const h of [22, 23, 0, 6]) { await at(h); assert.equal((await claim([A])).length, 0); }
await as(A, "select save_notification_settings(false,true,true,true,20::smallint,10::smallint)");
for (const h of [20, 9]) { await at(h); assert.equal((await claim([A])).length, 0); }
await at(10);
assert.equal((await claim([A]))[0].topic, "preuve");
ok("heures calmes par défaut et réglées, puis rattrapage");
await no(/violates check/, () => as(A, "select save_notification_settings(true,true,true,true,3::smallint,7::smallint)"));
await reset();
await as(A, "select save_notification_settings(false,false,true,true,22::smallint,7::smallint)");
assert.equal((await claim([A])).length, 0);
ok("sujets coupés");
await q("update proofs set status='validee' where id=$1", [waiting]);

// Flamme : A a joué hier, pas aujourd'hui
await as(A, "select save_notification_settings(true,true,true,true,22::smallint,7::smallint)");
await at(19);
await q("update profiles set onboarded_at=now()-interval '8 days' where id=$1", [A]);
await q("delete from programs where user_id=$1", [A]);
await q("delete from quests where user_id=$1", [A]);
const play = (d, s = "validee") => q(`insert into quests(user_id,source,title,sets,target,unit,xp,quest_date,status) values($1,'perso','Squats',1,5,'reps',10,private.today($1)-$2::int,$3::quete_statut) returning id`, [A, d, s]);
await play(1);
assert.equal((await q("select private.today($1)=any(private.rest_days($1)) r", [A]))[0].r, false);
await proof(B, A);
m = await claim([A]);
assert.equal(m[0].topic, "flamme");
assert.deepEqual(m[0].details, { jours: 1, joker: false, moment: "soir", heures: 5 });
ok("flamme en danger le soir, avant les preuves");
assert.equal((await claim([A]))[0].topic, "preuve");
for (let i = 0; i < 3; i++) { await proof(C, A); assert.equal((await claim([A]))[0].topic, "preuve"); }
await proof(C, A);
assert.equal((await claim([A])).length, 0);
ok("cinq messages par jour, pas un de plus");
await reset(); await q("update proofs set status='validee'");
await at(18);
assert.ok(!(await claim([A])).some((x) => x.topic === "flamme"));
await reset(); await at(19);
await q("delete from program_items where program_id in (select id from programs where user_id=$1)", [A]);
assert.equal((await claim([A])).length, 0);
ok("pas d'alerte avant 19 h ni un jour de repos");
await q("delete from programs where user_id=$1", [A]);
const [t] = await play(0, "en_attente");
assert.equal((await claim([A])).length, 0);
ok("journée faite, flamme tranquille");
await q("delete from quests where id=$1", [t.id]);
await q("update quests set quest_date=private.today($1)-5 where user_id=$1", [A]);
assert.equal((await claim([A])).length, 0);
ok("flamme éteinte, pas d'alerte");

// Joueur parti
await at(8);
await q("update profiles set onboarded_at=now()-interval '40 days' where id=$1", [A]);
await q("delete from programs where user_id=$1", [A]);
await q("update quests set quest_date=private.today($1)-15 where user_id=$1", [A]);
assert.equal((await claim([A])).length, 0);
ok("silence après deux semaines d'absence");

// Même téléphone, autre compte ; réveil ; effacement
await push(C, "tel5");
assert.ok(!(await as(A, "select endpoint from push_subscriptions")).some((s) => s.endpoint.endsWith("tel5")));
ok("un téléphone suit le dernier compte");
const [{ token }] = await q("select token from private.scheduler");
assert.equal(token.length, 64);
assert.equal((await svc("select check_scheduler($1) r", [token]))[0].r, true);
for (const bad of ["", null, "x"]) assert.equal((await svc("select check_scheduler($1) r", [bad]))[0].r, false);
ok("jeton du réveil vérifié");
await db.query("delete from auth.users");
assert.equal((await q("select (select count(*) from push_subscriptions)+(select count(*) from notifications)+(select count(*) from notification_settings) n"))[0].n, 0);
ok("compte effacé");
done();

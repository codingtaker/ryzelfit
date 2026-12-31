// Motivation : coup de coude, quête surprise, coffre de la semaine, retour en douceur.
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
const svc = (s, p) => as("", s, p, "service_role");
const claim = async (u) => (await svc("select * from claim_notifications($1)", [[u]]))[0];
const at = async (hour) => {
  const utc = (await q("select extract(hour from now() at time zone 'UTC')::int h"))[0].h;
  let shift = hour - utc; if (shift > 12) shift -= 24; if (shift < -12) shift += 24;
  await q("update profiles set timezone=$1", [`Etc/GMT${shift > 0 ? "-" : "+"}${Math.abs(shift)}`]);
};
const xp = async (u) => (await q("select xp from profiles where id=$1", [u]))[0].xp;
// Le programme décide des repos : on fixe le jour voulu sans dépendre de la date du test.
const setDay = async (u, rest) => {
  await as(u, "select * from open_day()");
  await q("delete from quests where user_id=$1 and source='programme'", [u]);
  await q(`delete from program_items i using programs g where g.id=i.program_id and g.user_id=$1 and i.day=private.today($1)-g.starts_on+1`, [u]);
  if (!rest) await q(`insert into program_items(program_id,day,position,exercise_id,sets,target,rest_seconds)
    select id, private.today($1)-starts_on+1, 1, 'squats', 1, 8, 30 from programs where user_id=$1 and private.today($1) between starts_on and starts_on+6`, [u]);
};
const add = async (u, date = "private.today($1)", status = "validee") => (await q(`insert into quests(user_id,source,title,sets,target,unit,xp,quest_date,status)
  values($1,'perso','Test',1,10,'reps',10,${date},'${status}') returning id`, [u]))[0].id;
const wipe = async (u) => { await q("delete from quests where user_id=$1", [u]); };
await at(12);
await q("update profiles set onboarded_at=now()-interval '60 days'");
for (const u of [A, B, C]) await setDay(u, false);

// Coup de coude
const status = async (u) => as(u, "select * from nudge_status()");
assert.deepEqual(await status(A), [{ user_id: B, sent: false }]);
await as(A, "select nudge_friend($1)", [B]);
await no(/Un seul coup de coude/, () => as(A, "select nudge_friend($1)", [B]));
assert.deepEqual(await status(A), [{ user_id: B, sent: true }]);
assert.deepEqual(await as(B, "select * from my_nudges() n"), [{ n: "Alpha" }]);
assert.equal((await as(A, "select * from my_nudges() n")).length, 0);
ok("un coup de coude par jour, visible par l'allié seulement");
await no(/plus ton allié/, () => as(A, "select nudge_friend($1)", [C]));
await no(/plus ton allié/, () => as(A, "select nudge_friend($1)", [A]));
await add(A, undefined, "en_attente");
await no(/Alpha a déjà bougé/, () => as(B, "select nudge_friend($1)", [A]));
assert.equal((await status(B)).length, 0);
await wipe(A); await setDay(A, true);
await no(/repos pour Alpha/, () => as(B, "select nudge_friend($1)", [A]));
assert.equal((await status(B)).length, 0);
ok("ni après l'effort, ni un jour de repos");
await setDay(A, false);
const push = (u) => as(u, "select save_push($1,$2,$3)", ["https://fcm.googleapis.com/fcm/send/" + u, "B".repeat(87), "a".repeat(22)]);
await push(B);
await q("update surprises set done=true");
let m = await claim(B);
assert.equal(m.topic, "coup"); assert.deepEqual(m.details, { de: ["Alpha"] });
assert.notEqual((await claim(B))?.topic, "coup");
await q("delete from notifications");
await as(B, "select save_notification_settings(true,true,true,true,22::smallint,7::smallint,false)");
assert.notEqual((await claim(B))?.topic, "coup");
await as(B, "select save_notification_settings(true,true,true,true,22::smallint,7::smallint)");
await add(B, undefined, "en_attente");
assert.notEqual((await claim(B))?.topic, "coup");
await wipe(B);
ok("notification une fois, réglable, inutile si la journée est faite");

// Quête surprise
const surprise = async (u) => (await q("select * from quests where user_id=$1 and source='surprise'", [u]))[0];
const row = async (u) => (await q("select *, opens_at at time zone (select timezone from profiles where id=$1) as local, private.week_of(private.today($1)) as monday from surprises where user_id=$1", [u]))[0];
await no(/permission denied/, () => as(A, "select * from surprises"));
let drawn = 0;
for (let i = 0; i < 60; i++) {
  await q("delete from surprises where user_id=$1", [C]);
  await q("select private.open_surprise($1)", [C]);
  const [r] = await q(`select extract(hour from s)*60+extract(minute from s) as m, s::date between private.today($1) and private.week_of(private.today($1))+6 as inside, late
    from (select opens_at at time zone p.timezone as s, opens_at > now() + interval '1 hour' as late from surprises x join profiles p on p.id=x.user_id where p.id=$1) y`, [C]);
  if (!r) continue;
  drawn++;
  assert.ok(Number(r.m) >= 600 && Number(r.m) <= 1080 && Number(r.m) % 15 === 0 && r.inside && r.late);
}
assert.ok(drawn > 0);
assert.equal(await surprise(C), undefined);
ok("heure tirée entre 10 h et 18 h, dans la semaine, jamais dévoilée");
const plan = (u, ago) => q(`insert into surprises(user_id,week,opens_at) values($1,private.week_of(private.today($1)),now()-$2::interval)
  on conflict (user_id,week) do update set opens_at=excluded.opens_at, done=false`, [u, ago]);
await plan(A, "5 minutes");
await as(A, "select * from open_day()"); await as(A, "select * from open_day()");
let s = await surprise(A);
assert.equal(s.xp, 20); assert.equal(s.status, "a_faire"); assert.equal(s.sets, 1);
assert.ok(Math.abs(new Date(s.expires_at) - Date.now() - 115 * 6e4) < 6e4);
assert.equal((await q("select 1 from quests where source='surprise'")).length, 1);
ok("ouverte à l'heure, une seule fois, deux heures, double XP");
const send = async (u, quest, to) => {
  const path = `${u}/${quest}/${crypto.randomUUID()}.webm`;
  await as(u, "insert into storage.objects(bucket_id,name) values('preuves',$1)", [path]);
  return (await as(u, "select submit_proof($1,$2,20,$3) id", [quest, path, to]))[0].id;
};
await q("update quests set expires_at=now()-interval '11 minutes' where id=$1", [s.id]);
await no(/refermée/, () => send(A, s.id, B));
await q("update quests set expires_at=now()-interval '5 minutes' where id=$1", [s.id]);
let before = await xp(A);
let p = await send(A, s.id, B);
await as(B, "select review_proof($1,false,null)", [p]);
await q("update quests set expires_at=now()-interval '5 hours' where id=$1", [s.id]);
p = await send(A, s.id, B);
await as(B, "select review_proof($1,true,null)", [p]);
assert.equal(await xp(A), before + 20);
ok("fermeture avec dix minutes de marge, second essai permis, XP comptée");
await q("delete from quests where source='surprise'");
await plan(A, "3 hours"); await as(A, "select * from open_day()");
assert.equal(await surprise(A), undefined); assert.equal((await row(A)).done, true);
ok("manquée : pas de rattrapage");
await setDay(A, true); await plan(A, "5 minutes"); await as(A, "select * from open_day()");
assert.equal(await surprise(A), undefined);
const r = await row(A);
assert.ok(r.done || new Date(r.opens_at) > new Date(Date.now() + 23 * 36e5));
ok("jour de repos : repoussée au lendemain");
await setDay(A, false); await wipe(A);
await q("insert into exercise_pains(user_id,exercise_id) select $1,id from exercises where id not in ('squats')", [A]);
await plan(A, "5 minutes"); await push(A); await q("delete from notifications");
await q("insert into notifications(user_id,kind,source_key,message_id) values($1,'defi','x',gen_random_uuid()),($1,'defi','y',gen_random_uuid())", [A]);
m = await claim(A);
assert.equal(m.topic, "surprise"); assert.equal(m.details.titre, "Squats"); assert.equal(m.details.xp, 20);
assert.ok(m.details.minutes >= 113 && m.details.minutes <= 115);
await q("delete from notifications where kind='surprise'");
await q("insert into notifications(user_id,kind,source_key,message_id) select $1,'defi','z'||n,gen_random_uuid() from generate_series(1,3) n", [A]);
assert.equal(await claim(A), undefined);
ok("notification prioritaire, douleurs respectées, cinq par jour au maximum");
await q("delete from exercise_pains"); await q("delete from notifications");

// Coffre de la semaine
const chest = async (u) => (await as(u, "select * from chest_status()"))[0];
await wipe(A);
const monday = "private.week_of(private.today($1))";
for (let i = 0; i < 4; i++) await add(A, `${monday}+${i}`);
await add(A, `${monday}+3`); await add(A, `${monday}+4`, "en_attente"); await add(A, `${monday}-1`);
assert.deepEqual(await chest(A), { days: 4, ready: false, opened: false });
await no(/cinq jours actifs/, () => as(A, "select open_chest()"));
await add(A, `${monday}+4`);
assert.deepEqual(await chest(A), { days: 5, ready: true, opened: false });
const reward = (await as(A, "select open_chest() r"))[0].r;
assert.ok(reward);
assert.deepEqual(await chest(A), { days: 5, ready: false, opened: true });
await no(/cinq jours actifs/, () => as(A, "select open_chest()"));
assert.equal((await q("select 1 from user_badges where user_id=$1 and badge='tresor'", [A])).length, 1);
ok("cinq jours validés, un coffre, un badge");
await q("delete from quests where user_id=$1", [A]);
for (let i = 1; i <= 5; i++) await add(A, `${monday}-${i}`);
assert.equal((await chest(A)).ready, true);
await as(A, "select open_chest()");
await q("delete from quests where user_id=$1", [A]);
for (let i = 8; i <= 12; i++) await add(A, `${monday}-${i}`);
assert.equal((await chest(A)).ready, false);
ok("le coffre de la semaine passée reste ouvrable, pas les plus vieux");
const kind = async (i) => (await q("select kind from rewards where id=$1", [i]))[0].kind;
const other = (await q("select id from rewards where id not in (select reward_id from chests) and kind='titre' limit 1"))[0].id;
await no(/pas encore à toi/, () => as(A, "select wear_rewards($1,null)", [other]));
const mine = await kind(reward);
await as(A, "select wear_rewards($1,$2)", mine === "titre" ? [reward, null] : [null, reward]);
await no(/pas encore à toi/, () => as(A, "select wear_rewards($1,$2)", mine === "titre" ? [null, reward] : [reward, null]));
await no(/pas encore à toi/, () => as(B, "select wear_rewards($1,$2)", mine === "titre" ? [reward, null] : [null, reward]));
assert.equal((await as(B, "select coalesce(title,frame) t from profiles where id=$1", [A]))[0].t, reward);
await as(A, "select wear_rewards(null,null)");
ok("on ne porte que ce qu'on a gagné");
await q("delete from chests"); await q("delete from quests where user_id=$1", [A]);
await q("insert into chests(user_id,week,reward_id) select $1, date '2020-01-06' + 7 * row_number() over ()::int, id from rewards", [A]);
for (let i = 0; i < 5; i++) await add(A, `${monday}+${i}`);
before = await xp(A);
assert.equal((await as(A, "select open_chest() r"))[0].r, null);
assert.equal(await xp(A), before + 50);
ok("tout gagné : 50 XP");
await no(/permission denied/, () => as(A, "insert into chests(user_id,week) values($1,'2026-01-05')", [A]));
await no(/permission denied/, () => as(A, "insert into nudges values($1,$2,'2026-01-05')", [A, B]));
assert.equal((await as(B, "select * from chests")).length, 0);

// Retour en douceur
const back = async (u) => q("select * from quests where user_id=$1 and source='retour'", [u]);
await wipe(C); await as(C, "select * from open_day()");
assert.equal((await back(C)).length, 0);
await add(C, "private.today($1)-6"); await as(C, "select * from open_day()");
assert.equal((await back(C)).length, 0);
await q("update quests set quest_date=private.today($1)-7 where user_id=$1 and source='perso'", [C]);
await as(C, "select * from open_day()"); await as(C, "select * from open_day()");
const [easy] = await back(C);
assert.equal((await back(C)).length, 1); assert.equal(easy.sets, 1); assert.equal(easy.xp, 10);
ok("après sept jours : une quête légère, une fois par jour, jamais pour un débutant du jeu");
await q("insert into friendships values ($1,$2)", [B, C]);
before = await xp(C);
p = await send(C, easy.id, B);
await as(B, "select review_proof($1,true,null)", [p]);
assert.equal(await xp(C), before + 40);
await q("delete from quests where id=$1", [easy.id]);
await add(C); await as(C, "select * from open_day()");
assert.equal((await back(C)).length, 0);
ok("30 XP de bonus, puis plus rien une fois reparti");
await no(/permission denied/, () => as(A, "select private.open_surprise($1)", [A]));
done();

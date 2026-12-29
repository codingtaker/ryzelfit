// Saisons : classement du mois, résultats figés, régularité, droits.
import assert from "node:assert/strict";
import { openBase, files, id, ok, refuse as no, done } from "./base.mjs";
const { db, migrate, as } = await openBase();
await migrate(files);
const [A, B, C, D] = ["a", "b", "c", "d"].map(id);
const q = async (s, p = []) => (await db.query(s, p)).rows;
for (const u of [A, B, C, D]) await q("insert into auth.users values ($1)", [u]);
for (const [u, n] of [[A, "Alpha"], [B, "Beta"], [C, "Gamma"], [D, "Delta"]])
  await as(u, `select complete_onboarding($1,'debutant','UTC','forme','aucun',5::smallint,'')`, [n]);
await q("insert into friendships values ($1,$2),($1,$3)", [A, B, C]);
await q("update profiles set onboarded_at = private.this_month() - interval '70 days'");
const first = (sql) => q(`create or replace function private.first_season() returns date language sql stable set search_path = '' as $$ select ${sql}; $$`);
const month = async (back = 0) => (await q(`select to_char(private.this_month() - make_interval(months => $1), 'YYYY-MM-DD') m`, [back]))[0].m;
let k = 0;
const xp = (u, amount, at) => q(`insert into xp_events(user_id,amount,reason,source_key,created_at) values($1,$2,'quete',$3,${at})`, [u, amount, "t" + k++]);
const play = (u, n, back = 1) => q(`insert into quests(user_id,source,title,sets,target,unit,xp,quest_date,status)
  select $1,'perso','Test',1,10,'reps',10,(private.this_month() - make_interval(months => $3))::date + g,'validee' from generate_series(0,$2::int-1) g`, [u, n, back]);
const results = (u) => q(`select to_char(month,'YYYY-MM-DD') as month, xp, active_days, place, players, regular from season_results where user_id=$1 order by month`, [u]);
const start = "private.this_month()::timestamp at time zone 'UTC'";

assert.equal((await q("select private.first_season()::text d"))[0].d, "2027-01-01");
// Avant la première saison : rien ne s'affiche ni ne se fige.
await first("(private.this_month() + interval '1 month')::date");
await xp(A, 10, `${start} - interval '3 days'`);
assert.deepEqual(await as(A, "select * from season_ranking()"), []);
await as(A, "select claim_seasons()");
assert.deepEqual(await results(A), []);
ok("rien avant la première saison");

await first("(private.this_month() - interval '1 month')::date");
await q("delete from xp_events");

// Mois en cours : bornes exactes, alliés seulement, places partagées
await xp(A, 30, start); await xp(A, 500, `${start} - interval '1 second'`);
await xp(B, 30, "now()"); await xp(C, 5, "now()"); await xp(D, 999, "now()");
const now = await as(A, "select * from season_ranking()");
assert.deepEqual(now.map((r) => [r.user_id, r.xp, r.place]), [[A, 30, 1], [B, 30, 1], [C, 5, 3]]);
ok("classement du mois : bornes, alliés seulement, ex aequo");
assert.deepEqual((await as(B, "select * from season_ranking()")).map((r) => r.user_id), [A, B]);
ok("chacun voit le classement de ses propres alliés");

// Saison passée : A 500, B 700, C sans XP mais 12 jours actifs
await xp(B, 700, `${start} - interval '2 days'`);
await play(A, 11); await play(C, 12); await play(D, 1);
await as(A, "select claim_seasons()");
const last = await month(1);
assert.deepEqual(await results(A), [{ month: last, xp: 500, active_days: 11, place: 2, players: 2, regular: false }]);
ok("saison figée : 2e sur 2, onze jours ne suffisent pas à la régularité");
await q("delete from friendships where $1 in (user_a,user_b) and $2 in (user_a,user_b)", [A, B]);
await xp(A, 100, `${start} - interval '1 day'`);
await as(A, "select claim_seasons()");
assert.equal((await results(A))[0].xp, 500); assert.equal((await results(A))[0].place, 2);
ok("un résultat figé ne change plus");

const n = (await as("", "select close_all_seasons() n", [], "service_role"))[0].n;
assert.equal(n, 3);
assert.equal((await as("", "select close_all_seasons() n", [], "service_role"))[0].n, 0);
ok("la nuit fige les autres, une seule fois");
assert.deepEqual(await results(C), [{ month: last, xp: 0, active_days: 12, place: null, players: 2, regular: true }]);
ok("régulier sans XP : badge, mais pas de place");
assert.equal((await results(D))[0].place, null);
ok("sans allié : pas de place");
assert.equal((await results(B))[0].players, 1); assert.equal((await results(B))[0].place, null);
ok("seul à marquer : pas de podium");

// Rattrapage de plusieurs mois, à partir de l'inscription ; un mois vide ne laisse rien
await q("delete from season_results");
await first("(private.this_month() - interval '6 months')::date");
await play(B, 3, 2);
await as(B, "select claim_seasons()");
assert.deepEqual((await results(B)).map((r) => r.month), [await month(2), last]);
await q("update profiles set onboarded_at=now() where id=$1", [D]);
await as(D, "select claim_seasons()");
assert.deepEqual(await results(D), []);
ok("rattrapage depuis l'inscription, mois vides ignorés");

// Droits
await as(A, "select claim_seasons()");
assert.equal((await as(A, "select * from season_results")).every((r) => r.user_id === A), true);
assert.equal((await as(D, "select * from season_results")).length, 0);
await as(A, "select mark_seasons_seen()");
assert.equal((await q("select count(*)::int n from season_results where seen_at is not null and user_id<>$1", [A]))[0].n, 0);
assert.equal((await q("select count(*)::int n from season_results where seen_at is null and user_id=$1", [A]))[0].n, 0);
ok("chacun ne lit et ne range que ses saisons");
await no(/permission denied/, () => as(A, "update season_results set place=1"));
await no(/permission denied/, () => as(A, "insert into season_results(user_id,month,xp,active_days,players,regular) values($1,$2,1,1,1,true)", [A, last]));
await no(/permission denied/, () => as(A, "select close_all_seasons()"));
await no(/permission denied/, () => as(A, "select private.close_seasons($1)", [B]));
await no(/permission denied/, () => as("", "select * from season_ranking()", [], "anon"));
const total = (await q("select xp from profiles where id=$1", [A]))[0].xp;
await as(A, "select claim_seasons()");
assert.equal((await q("select xp from profiles where id=$1", [A]))[0].xp, total);
ok("l'XP totale ne bouge pas");
await q("delete from auth.users where id=$1", [C]).catch(() => q("delete from profiles where id=$1", [C]));
await q("delete from profiles where id=$1", [C]);
assert.deepEqual(await results(C), []);
ok("compte effacé : saisons effacées");
done();

// Règles du coach IA : réponses refusées, repos, flamme, douleurs, tâche de nuit.
import assert from "node:assert/strict";
import { openBase, files, id, ok, refuse as no, done } from "./base.mjs";
const { db, migrate, as } = await openBase();
const COACH = files.findIndex((f) => f.endsWith("_coach.sql"));
await migrate(files.slice(0, COACH));
const [A, B, C, D, E] = ["a", "b", "c", "d", "e"].map(id);
for (const u of [A, B, C, D, E]) await db.query("insert into auth.users values ($1)", [u]);
const svc = (q, p) => as("", q, p, "service_role");
const q = async (s, p = []) => (await db.query(s, p)).rows;
const onb = (u, nm, l, d = 5, g = "aucun", x = "") =>
  as(u, `select complete_onboarding($1,$2,'Africa/Lome','forme',$3,$4::smallint,$5)`, [nm, l, g, d, x]);
await onb(A, "Alpha", "debutant");
await onb(B, "Beta", "avance", 6, "salle", "Genou gauche");
await onb(D, "Delta", "debutant", 2);
// Historique d'avant le coach : A inscrit depuis 16 jours, actif sauf repos et un jour.
await db.query(`update profiles set onboarded_at=now()-interval '16 days' where id=$1`, [A]);
for (const d of [0, 1, 3, 4, 5, 7, 8, 10, 11, 12, 14])
  await db.query(
    `insert into quests(user_id,source,position,title,sets,target,unit,xp,quest_date,status) values($1,'programme',1,'Squats',1,5,'reps',10,(now()-interval '16 days')::date+$2::int,'validee')`,
    [A, d],
  );
const before = (await q("select * from private.streak($1)", [A]))[0];
await migrate(files.slice(COACH));
ok("5 migrations");
assert.deepEqual((await q("select * from private.streak($1)", [A]))[0], before);
ok("flamme inchangee par la migration " + JSON.stringify(before));
assert.equal((await q(`select count(*)::int n from quests where exercise_id='squats'`))[0].n, 11);
await as(A, "select * from open_day()");
const pa = (
  await q(
    "select * , (select count(distinct day)::int from program_items i where program_id=programs.id) d from programs where user_id=$1",
    [A],
  )
)[0];
assert.equal((await q(`select $1::date-(now()-interval '16 days')::date d`, [pa.starts_on]))[0].d, 14);
assert.equal(pa.d, 5);
ok("semaines alignees sur l inscription");
assert.equal((await q("select * from private.streak($1)", [A]))[0].current, before.current);
await as(D, "select * from open_day()");
assert.equal(
  (await q(`select count(distinct day)::int d from program_items join programs p on p.id=program_id where user_id=$1`, [D]))[0].d,
  2,
);
ok("jours choisis respectes");
// droits
for (const f of ["coach_due()", "coach_begin('" + A + "',false)", "coach_save('" + A + "','{}')", "coach_fail('" + A + "',true)"])
  await assert.rejects(() => as(A, "select " + f), /permission denied/);
ok("fonctions du coach fermees aux joueurs");
await no(/permission denied/, () => as(A, "select * from coach_calls"));
assert.equal((await as(A, "select * from programs")).length, 1);
assert.equal((await as(C, "select * from program_items")).length, 0);
ok("programmes prives");
// accord
const begin = async (u, night = false) => (await svc("select coach_begin($1,$2) j", [u, night]))[0].j;
assert.equal(await begin(B), null);
ok("sans accord, rien");
await as(B, "select set_coach(true)");
let b = await begin(B);
assert.equal(b.brief.nombre_de_seances, 6);
assert.equal(b.brief.gene_signalee, "Genou gauche");
assert.ok(b.brief.catalogue.some((e) => e.id === "rameur"));
assert.ok(!JSON.stringify(b).includes("Beta") && !JSON.stringify(b).includes(B));
ok("brief complet et anonyme");
assert.equal(await begin(B), null);
ok("un seul appel par semaine");
const L = Object.fromEntries((await q(`select * from exercise_limits where level='avance'`)).map((x) => [x.exercise_id, x]));
const mk = (days, ex = ["squats", "pompes", "gainage"], lim = L) => ({
  message: "Allez !",
  jours: days.map((j) => ({ jour: j, quetes: ex.map((e) => ({ exercice: e, series: 1, objectif: lim[e].min_target, repos: 60 })) })),
});
const save = (p, c) => svc("select coach_save($1,$2)", [p, JSON.stringify(c)]);
const good = mk([1, 2, 3, 4, 5, 6]);
const mut = (f) => {
  const c = structuredClone(good);
  f(c);
  return c;
};
const P = b.program;
await no(/exactement 6/, () => save(P, mk([1, 2, 3, 4, 5])));
await no(/exactement 6/, () => save(P, mk([1, 2, 3, 4, 5, 6, 7])));
await no(/exactement/, () => save(P, {}));
await no(/non disponible/, () => save(P, mk([1, 1, 2, 3, 4, 5])));
await no(/non disponible/, () => save(P, mk([1, 2, 3, 4, 5, 8])));
await no(/trois quêtes/, () =>
  save(
    P,
    mut((c) => c.jours[0].quetes.pop()),
  ),
);
await no(/non autorisé/, () =>
  save(
    P,
    mut((c) => (c.jours[0].quetes[0].exercice = "traction")),
  ),
);
await no(/Volume/, () =>
  save(
    P,
    mut((c) => (c.jours[0].quetes[0].objectif = 999)),
  ),
);
await no(/Volume/, () =>
  save(
    P,
    mut((c) => (c.jours[0].quetes[0].objectif = 1)),
  ),
);
await no(/Volume/, () =>
  save(
    P,
    mut((c) => (c.jours[0].quetes[0].series = 6)),
  ),
);
await no(/Volume/, () =>
  save(
    P,
    mut((c) => delete c.jours[0].quetes[0].repos),
  ),
);
await no(/unique/, () =>
  save(
    P,
    mut((c) => (c.jours[0].quetes[1] = { ...c.jours[0].quetes[0] })),
  ),
);
await no(/invalid input/, () =>
  save(
    P,
    mut((c) => (c.jours[0].quetes[0].series = 1.5)),
  ),
);
assert.equal((await q("select origin from programs where id=$1", [P]))[0].origin, "type");
assert.equal((await q("select count(*)::int n from program_items where program_id=$1", [P]))[0].n, 18);
ok("programme type intact apres les refus");
await save(P, good);
assert.deepEqual((await q("select origin,message from programs where id=$1", [P]))[0], { origin: "ia", message: "Allez !" });
await no(/Aucun appel/, () => save(P, good));
await as(B, "select * from open_day()");
const qb = await as(B, `select * from quests where user_id='${B}'`);
assert.equal(qb.length, 3);
assert.equal(qb[0].rest_seconds, 60);
assert.equal(qb[0].xp, 30);
ok("quetes du jour creees depuis l IA");
// echec
await as(A, "select set_coach(true)");
b = await begin(A);
ok("milieu de semaine: " + JSON.stringify([b.brief.jours_disponibles, b.brief.nombre_de_seances, b.brief.jours_deja_fixes]));
assert.ok(b.brief.catalogue.every((e) => !["burpees", "rameur", "tirage_elastique"].includes(e.id)));
assert.equal(b.brief.semaine_passee.length > 0, true);
await svc("select coach_fail($1,true)", [b.program]);
b = await begin(A);
assert.ok(b);
ok("refus non facture: nouvel essai");
await svc("select coach_fail($1,false)", [b.program]);
assert.equal(await begin(A), null);
ok("echec facture: consomme");
assert.equal((await as(A, "select * from coach_status()"))[0].call_status, "echec");
// douleur
await as(B, `select report_pain('squats')`);
assert.equal((await q(`select count(*)::int n from quests where user_id=$1`, [B]))[0].n, 2);
assert.equal((await q(`select count(*)::int n from program_items where program_id=$1 and exercise_id='squats'`, [P]))[0].n, 0);
await as(B, "select * from open_day()");
assert.equal((await q(`select count(*)::int n from quests where user_id=$1`, [B]))[0].n, 2);
assert.equal((await as(A, "select * from exercise_pains")).length, 0);
ok("douleur: exercice retire, prive");
await as(B, `select accept_invite((select code from invites limit 0))`).catch(() => {});
await db.query("insert into friendships values($1,$2)", [A, B]);
// Hors bonus du premier allié, vérifié dans solo.test.mjs.
const xp = async (u) => (await q("select xp - (select coalesce(sum(amount), 0)::int from xp_events where user_id = $1 and reason = 'allie') as xp from profiles where id=$1", [u]))[0].xp;
for (const x of await q("select id from quests where user_id=$1", [B])) {
  const p = `${B}/${x.id}/v.webm`;
  await as(B, `insert into storage.objects(bucket_id,name) values('preuves',$1)`, [p]);
  const r = (await as(B, "select submit_proof($1,$2,5,$3) id", [x.id, p, A]))[0].id;
  await as(A, "select review_proof($1,true,null)", [r]);
}
assert.equal(await xp(B), 80);
ok("journee complete a deux quetes: 30+30+20");
await as(B, `select rate_week($1,'facile')`, [P]);
await no(/introuvable/, () => as(A, `select rate_week($1,'dur')`, [P]));
await no(/feeling/, () => as(B, `select rate_week($1,'x')`, [P]));
// niveau : seances futures remplacees, repos conserves
const dd = async () => (await q("select array_agg(distinct day order by day) d from program_items where program_id=$1", [P]))[0].d;
const d0 = await dd();
await onb(B, "Beta", "debutant", 2);
assert.deepEqual(await dd(), d0);
assert.equal((await q("select origin from programs where id=$1", [P]))[0].origin, "type");
assert.equal(
  (
    await q(
      `select count(*)::int n from program_items i where program_id=$1 and day>1 and not exists(select 1 from exercise_limits l where l.level='debutant' and l.exercise_id=i.exercise_id)`,
      [P],
    )
  )[0].n,
  0,
);
ok("changement de niveau sans deplacer les repos");
// semaine suivante, de nuit. L'avance de 4 h de coach_day() est figée : le test doit passer à toute heure.
await db.exec(
  `create or replace function private.coach_day(p_user uuid) returns date language sql stable as 'select private.today(p_user)'`,
);
await db.query(`update profiles set onboarded_at=onboarded_at-interval '7 days' where id=$1`, [B]);
await db.query("update programs set starts_on=starts_on-7 where user_id=$1", [B]);
await db.query("update quests set quest_date=quest_date-7 where user_id=$1", [B]);
await db.query("update coach_calls set starts_on=starts_on-7 where user_id=$1", [B]);
const due = (await svc("select * from coach_due()")).map((x) => x.coach_due);
assert.deepEqual(due, [B]);
b = await begin(B, true);
assert.equal(b.brief.ressenti_semaine_passee, "facile");
assert.equal(b.brief.semaine_passee.length, 2);
assert.equal(b.brief.semaine_passee[0].jour, 1);
assert.equal(b.brief.semaine_passee[0].quantite_declaree, 5);
assert.ok(!b.brief.catalogue.some((e) => e.id === "squats"));
assert.equal(b.brief.nombre_de_seances, 2);
ok("nuit: ressenti, resultats, douleur exclue");
await as(B, `select clear_pain('squats')`);
const LD = Object.fromEntries((await q(`select * from exercise_limits where level='debutant'`)).map((x) => [x.exercise_id, x]));
await save(b.program, mk([2, 5], ["squats", "marche", "etirements"], LD));
assert.equal((await as(B, "select * from open_day()"))[0].program_day, 1);
assert.equal((await q("select count(*)::int n from quests where user_id=$1 and quest_date=private.today($1) and source='programme'", [B]))[0].n, 0);
assert.ok((await q("select private.today($1)=any(private.rest_days($1)) r", [B]))[0].r);
ok("jour 1 en repos choisi par l IA");
// toutes les limites couvrent les programmes types
assert.equal(
  (
    await q(
      `select count(*)::int n from program_templates t left join exercise_limits l using(level,exercise_id) where l.exercise_id is null or t.sets>l.max_sets or t.target not between l.min_target and l.max_target`,
    )
  )[0].n,
  0,
);
ok("programmes types dans les limites");
await db.query("delete from auth.users");
assert.equal((await q("select count(*)::int n from programs"))[0].n, 0);
ok("compte efface");
done();

// Guide des exercices : tout le catalogue est expliqué, et chaque dessin tient dans son cadre.
import assert from "node:assert/strict";
import { openBase, files, ok, done } from "./base.mjs";
import { skeleton, topOf } from "../lib/figure.ts";
import { GUIDES, hasGuide } from "../lib/guide.ts";
const { db, migrate } = await openBase();
await migrate(files);
const { rows } = await db.query("select id from exercises order by id");
assert.deepEqual(rows.map((r) => r.id), Object.keys(GUIDES).sort());
ok("un guide par exercice, ni plus ni moins");
assert.ok(!hasGuide(null) && !hasGuide("autre") && !hasGuide("toString"));
ok("exercice libre : pas de guide");
for (const [id, g] of Object.entries(GUIDES)) {
  assert.ok(g.steps.length >= 2 && g.mistakes.length >= 2 && g.what && g.easier && g.muscles, id);
  const top = topOf(g.steps.map((s) => s.pose));
  for (const [i, { pose, text }] of g.steps.entries()) {
    const s = skeleton(pose), where = `${id}, étape ${i + 1}`;
    assert.ok(text.length > 20, where);
    for (const [x, y] of [s.hip, s.shoulder, s.head, ...s.leg, ...s.leg2, ...s.arm, ...s.arm2])
      assert.ok(Math.abs(x) <= 96 && y >= top + 8 && y <= 1, `${where} : ${x.toFixed()} ${y.toFixed()} hors du cadre`);
    // Les deux pieds, ou les pieds et les mains, touchent le sol : personne ne flotte.
    const feet = Math.max(...s.leg.map((p) => p[1]), ...s.leg2.map((p) => p[1]));
    if (pose.on === "mains") assert.ok(s.arm.at(-1)[1] > -1 && feet < -2, `${where} : doit tenir sur les mains seules`);
    else if (!pose.lift && !["velo", "rameur", "marche"].includes(pose.prop)) assert.ok(feet > -7, `${where} : pieds à ${feet.toFixed()} du sol`);
  }
}
ok("dessins dans le cadre, pieds au sol");
done();

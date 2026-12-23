import { timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { prepareNight } from "@/lib/coach";
import { SUPABASE_URL } from "@/lib/env";

export const maxDuration = 60;

const HOUR = 36e5;

function authorized(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const wanted = Buffer.from(`Bearer ${secret}`);
  return given.length === wanted.length && timingSafeEqual(given, wanted);
}

// Chaque nuit : valide les preuves sans réponse, puis efface les vidéos jugées depuis 24 h
// (ou vieilles de 3 jours). C'est ce qui garde le stockage dans l'offre gratuite.
// Enfin, le coach IA prépare les semaines qui commencent.
export async function GET(request: Request) {
  if (!authorized(request)) return new Response("Accès refusé", { status: 401 });
  const admin = createClient(SUPABASE_URL, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });

  const { data: settled, error } = await admin.rpc("settle_expired_proofs");
  if (error) return Response.json({ error: error.message }, { status: 500 });

  const ago = (hours: number) => new Date(Date.now() - hours * HOUR).toISOString();
  const expired = `reviewed_at.lt.${ago(24)},created_at.lt.${ago(72)}`;
  let purged = 0;
  for (const table of ["proofs", "challenge_proofs"]) {
    for (;;) {
      const { data: old, error: e1 } = await admin.from(table).select("id, path")
        .is("purged_at", null).or(expired).limit(100);
      if (e1) return Response.json({ error: e1.message, settled, purged }, { status: 500 });
      if (!old.length) break;
      const { error: e2 } = await admin.storage.from("preuves").remove(old.map((p) => p.path));
      if (e2) return Response.json({ error: e2.message, settled, purged }, { status: 500 });
      const { error: e3 } = await admin.from(table)
        .update({ purged_at: new Date().toISOString() }).in("id", old.map((p) => p.id));
      if (e3) return Response.json({ error: e3.message, settled, purged }, { status: 500 });
      purged += old.length;
    }
  }
  return Response.json({ settled, purged, coach: await prepareNight() });
}

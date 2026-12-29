import { timingSafeEqual } from "node:crypto";
import { prepareNight } from "@/lib/coach";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { eraseOldReports, eraseVideos } from "@/lib/videos";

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
// (ou vieilles de 3 jours), les vidéos retirées et celles des comptes effacés. C'est ce qui garde le stockage dans l'offre gratuite.
// Enfin, le coach IA prépare les semaines qui commencent.
export async function GET(request: Request) {
  if (!authorized(request)) return new Response("Accès refusé", { status: 401 });
  const admin = supabaseAdmin();

  const { data: settled, error } = await admin.rpc("settle_expired_proofs");
  if (error) return Response.json({ error: error.message }, { status: 500 });

  // Après les validations. Un échec ici ne doit pas empêcher d'effacer les vidéos : la nuit suivante rattrape.
  const { data: seasons, error: e0 } = await admin.rpc("close_all_seasons");
  if (e0) console.error("Saisons", e0.message);

  const ago = (hours: number) => new Date(Date.now() - hours * HOUR).toISOString();
  const expired = `reviewed_at.lt.${ago(24)},created_at.lt.${ago(72)},status.eq.retiree`;
  let purged = 0;
  for (const table of ["proofs", "challenge_proofs"] as const) {
    for (;;) {
      const { data: old, error: e1 } = await admin.from(table).select("id, path")
        .is("purged_at", null).or(expired).limit(100);
      if (e1) return Response.json({ error: e1.message, settled, purged }, { status: 500 });
      if (!old.length) break;
      try { await eraseVideos(admin, table, old); }
      catch (e) { return Response.json({ error: e instanceof Error ? e.message : "Vidéos non effacées", settled, purged }, { status: 500 }); }
      purged += old.length;
    }
  }
  for (;;) {
    const { data: trash, error: e1 } = await admin.from("video_trash").select("path").limit(100);
    if (e1) return Response.json({ error: e1.message, settled, purged }, { status: 500 });
    if (!trash.length) break;
    const paths = trash.map((t) => t.path);
    const { error: e2 } = await admin.storage.from("preuves").remove(paths);
    const { error: e3 } = e2 ? { error: e2 } : await admin.from("video_trash").delete().in("path", paths);
    if (e3) return Response.json({ error: e3.message, settled, purged }, { status: 500 });
    purged += paths.length;
  }
  try { await eraseOldReports(admin); }
  catch (e) { return Response.json({ error: e instanceof Error ? e.message : "Signalements non nettoyés", settled, purged }, { status: 500 }); }
  return Response.json({ settled, purged, seasons, coach: await prepareNight() });
}

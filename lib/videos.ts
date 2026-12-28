import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";

type Db = ReturnType<typeof supabaseAdmin>;
export type ProofTable = "proofs" | "challenge_proofs";

/** Efface des vidéos, puis note qu'elles n'existent plus. */
export async function eraseVideos(db: Db, table: ProofTable, rows: { id: string; path: string }[]) {
  if (!rows.length) return;
  const { error } = await db.storage.from("preuves").remove(rows.map((r) => r.path));
  if (error) throw new Error(error.message);
  const { error: e2 } = await db.from(table).update({ purged_at: new Date().toISOString() }).in("id", rows.map((r) => r.id));
  if (e2) throw new Error(e2.message);
}

/** Efface tout de suite les vidéos que ce joueur a retirées. La tâche de nuit rattrape un échec. */
export async function eraseWithdrawn(user: string) {
  const db = supabaseAdmin();
  for (const table of ["proofs", "challenge_proofs"] as const) {
    const { data, error } = await db.from(table).select("id, path").eq("user_id", user).eq("status", "retiree").is("purged_at", null).limit(100);
    if (error) throw new Error(error.message);
    await eraseVideos(db, table, data);
  }
}

/** Garde une copie d'une vidéo signalée, que son auteur ne peut pas effacer. */
export async function keepReported(report: string, source: string) {
  const db = supabaseAdmin();
  const path = `signalements/${report}${source.slice(source.lastIndexOf("."))}`;
  const { error } = await db.storage.from("preuves").copy(source, path);
  if (error) throw new Error(error.message);
  const { error: e2 } = await db.from("reports").update({ path }).eq("id", report);
  if (e2) throw new Error(e2.message);
}

/** Efface les copies de plus de trente jours. Le signalement, lui, reste. */
export async function eraseOldReports(db: Db) {
  const { data, error } = await db.from("reports").select("id, path").not("path", "is", null)
    .lt("created_at", new Date(Date.now() - 30 * 864e5).toISOString()).limit(100).returns<{ id: string; path: string }[]>();
  if (error) throw new Error(error.message);
  if (!data.length) return;
  const { error: e2 } = await db.storage.from("preuves").remove(data.map((r) => r.path));
  if (e2) throw new Error(e2.message);
  const { error: e3 } = await db.from("reports").update({ path: null }).in("id", data.map((r) => r.id));
  if (e3) throw new Error(e3.message);
}

/** Vide le dossier d'un joueur, envois jamais terminés compris. */
export async function eraseFolder(user: string) {
  const bucket = supabaseAdmin().storage.from("preuves");
  const walk = async (folder: string): Promise<string[]> => {
    const { data, error } = await bucket.list(folder, { limit: 100 });
    if (error) throw new Error(error.message);
    // Un dossier n'a pas d'identifiant, un fichier si.
    return (await Promise.all(data.map((f) => (f.id ? [`${folder}/${f.name}`] : walk(`${folder}/${f.name}`))))).flat();
  };
  // Le stockage liste cent entrées à la fois : on recommence jusqu'à ce que tout soit vide.
  for (let paths = await walk(user); paths.length; paths = await walk(user)) {
    const { data: gone, error } = await bucket.remove(paths);
    if (error || !gone.length) throw new Error(error?.message ?? "Vidéos non effacées");
  }
}

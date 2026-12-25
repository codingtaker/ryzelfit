import { createClient } from "@supabase/supabase-js";
import { SUPABASE_URL } from "@/lib/env";
import { pushConfigured, sendNotifications } from "@/lib/push";

export const maxDuration = 60;

// Appelée par la base toutes les 15 minutes, avec un jeton qu'elle seule connaît et vérifie.
export async function POST(request: Request) {
  const token = request.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!token || !process.env.SUPABASE_SECRET_KEY) return new Response("Accès refusé", { status: 401 });
  const admin = createClient(SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
  const { data: allowed } = await admin.rpc("check_scheduler", { p_token: token });
  if (allowed !== true) return new Response("Accès refusé", { status: 401 });
  if (!pushConfigured()) return Response.json({ error: "Clés VAPID absentes" }, { status: 503 });
  return Response.json(await sendNotifications());
}

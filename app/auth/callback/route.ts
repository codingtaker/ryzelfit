import { NextResponse, type NextRequest } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { safeNext } from "@/lib/game";

// Retour de Google, confirmation d'e-mail et mot de passe oublié.
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  // Nos modèles d'e-mails : le lien marche dans n'importe quel navigateur, après un appui sur un bouton.
  if (url.searchParams.get("token_hash")) {
    return NextResponse.redirect(new URL(`/auth/confirmer${url.search}`, url.origin));
  }
  const code = url.searchParams.get("code");
  const next = safeNext(url.searchParams.get("next"));
  let reason = url.searchParams.get("error_code") ?? url.searchParams.get("error") ?? "sans code";
  if (code) {
    const supabase = await supabaseServer();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(next, url.origin));
    reason = error.code ?? error.name;
  }
  console.warn("Retour de connexion refusé :", reason.slice(0, 80));
  // Si la session existe déjà, proxy.ts mène directement à la suite.
  return NextResponse.redirect(new URL(`/connexion?erreur=lien&next=${encodeURIComponent(next)}`, url.origin));
}

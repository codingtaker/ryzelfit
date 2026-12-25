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
  if (code) {
    const supabase = await supabaseServer();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(safeNext(url.searchParams.get("next")), url.origin));
  }
  return NextResponse.redirect(new URL("/connexion?erreur=lien", url.origin));
}

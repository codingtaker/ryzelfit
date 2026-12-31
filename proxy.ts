import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { SITE, TEAM_HOST } from "@/lib/site";
import { safeNext } from "@/lib/game";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/env";

const PUBLIC = ["/connexion", "/auth/", "/rejoindre/", "/politique", "/conditions", "/effacer-compte", "/decouvrir"];

export async function proxy(request: NextRequest) {
  if (request.headers.get("host") === TEAM_HOST && request.method === "GET")
    return NextResponse.redirect(new URL(request.nextUrl.pathname + request.nextUrl.search, SITE));
  // Supabase revient à l'accueil quand il ne reconnaît pas l'adresse de retour : le code reste valable.
  if (request.nextUrl.pathname === "/" && request.nextUrl.searchParams.has("code")) {
    const url = request.nextUrl.clone();
    url.pathname = "/auth/callback";
    return NextResponse.redirect(url);
  }
  // Même cas pour nos e-mails : le jeton se retrouve collé à l'adresse d'accueil, sans « ? ».
  if (request.nextUrl.pathname.startsWith("/&token_hash=")) {
    const url = request.nextUrl.clone();
    url.search = url.pathname.slice(2);
    url.pathname = "/auth/confirmer";
    return NextResponse.redirect(url);
  }
  let response = NextResponse.next({ request });
  const supabase = createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  const { data } = await supabase.auth.getClaims();
  const path = request.nextUrl.pathname;

  if (!data?.claims && !PUBLIC.some((p) => path.startsWith(p))) {
    const url = request.nextUrl.clone();
    url.pathname = "/connexion";
    url.search = path === "/" ? "" : `?next=${encodeURIComponent(path)}`;
    return NextResponse.redirect(url);
  }
  // Déjà connecté : rien à faire ici. Android peut ouvrir deux fois le retour de Google, et le second échoue.
  if (data?.claims && path === "/connexion" && !request.nextUrl.searchParams.has("compte")) {
    const redirect = NextResponse.redirect(new URL(safeNext(request.nextUrl.searchParams.get("next")), request.nextUrl.origin));
    response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
    return redirect;
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/|api/|\\.well-known/|pose/|manifest.webmanifest|sw.js$|hors-ligne$|.*\\.(?:png|svg|ico|woff2?)$).*)"],
};

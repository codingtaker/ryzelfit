import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { SITE, TEAM_HOST } from "@/lib/site";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/env";

const PUBLIC = ["/connexion", "/auth/", "/rejoindre/", "/politique", "/conditions", "/effacer-compte"];

export async function proxy(request: NextRequest) {
  if (request.headers.get("host") === TEAM_HOST && request.method === "GET")
    return NextResponse.redirect(new URL(request.nextUrl.pathname + request.nextUrl.search, SITE));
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
  return response;
}

export const config = {
  matcher: ["/((?!_next/|api/|\\.well-known/|manifest.webmanifest|sw.js$|hors-ligne$|.*\\.(?:png|svg|ico|woff2?)$).*)"],
};

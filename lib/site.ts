/** L'adresse publique. Les autres adresses *.vercel.app demandent un compte de l'équipe Vercel. */
export const SITE = "https://ryzelfit.vercel.app";
/** Adresse de production interne : elle marche pour l'équipe, mais bloque les invités. */
export const TEAM_HOST = "ryzelfit-codingtakers-projects.vercel.app";

export const publicOrigin = (host: string | null, proto: string | null) =>
  !host || host.endsWith(".vercel.app") ? SITE : `${proto ?? "http"}://${host}`;

/** L'adresse publique. Les autres adresses *.vercel.app demandent un compte de l'équipe Vercel. */
export const SITE = "https://ryzelfit.vercel.app";
/** Adresse de production interne : elle marche pour l'équipe, mais bloque les invités. */
export const TEAM_HOST = "ryzelfit-codingtakers-projects.vercel.app";

/** Adresse publique de contact, affichée sur les pages d'information et exigée par le Play Store. */
export const CONTACT = "benicioallaglo@gmail.com";

export const ANDROID_APP = "com.codingtaker.ryzelfit";
/** Empreintes SHA-256 des clés qui signent l'application Android : celle de Google Play, puis la clé d'envoi. */
export const ANDROID_KEYS: string[] = [
  "2F:33:CC:52:A7:90:90:1E:ED:4F:E3:F7:4D:5E:27:5F:1B:50:00:01:29:08:96:45:5A:D0:03:84:22:EF:1A:C6",
];

export const publicOrigin = (host: string | null, proto: string | null) =>
  !host || host.endsWith(".vercel.app") ? SITE : `${proto ?? "http"}://${host}`;

/** L'adresse publique. Les autres adresses *.vercel.app demandent un compte de l'équipe Vercel. */
export const SITE = "https://ryzelfit.vercel.app";
/** Adresse de production interne : elle marche pour l'équipe, mais bloque les invités. */
export const TEAM_HOST = "ryzelfit-codingtakers-projects.vercel.app";

/** Adresse publique de contact, affichée sur les pages d'information et exigée par le Play Store. */
export const CONTACT = "benicioallaglo@gmail.com";

export const ANDROID_APP = "com.codingtaker.ryzelfit";
/** Empreintes SHA-256 des clés qui signent l'application Android : celles de Google Play, puis la clé d'envoi. */
export const ANDROID_KEYS: string[] = [
  // Google Play, clé de signature
  "09:AB:47:E8:73:D5:04:28:83:82:78:D6:19:04:9D:AA:7D:4C:01:A0:80:BF:BB:2B:61:DA:CC:69:4E:3F:87:F2",
  // Google Play, signature hybride d'Android 17 : clé classique
  "B8:90:7F:AF:07:80:E4:31:AC:C4:E5:BA:2E:68:45:F6:10:10:1F:F2:5C:3B:9C:48:7D:07:74:80:4D:57:4B:A4",
  // Google Play, signature hybride d'Android 17 : clé post-quantique
  "39:CA:63:F8:01:C6:02:F7:2A:6E:D6:7D:31:C9:94:F0:9C:17:F4:B8:63:8C:D3:2D:B6:92:65:1C:1B:64:47:A2",
  // Clé d'envoi
  "2F:33:CC:52:A7:90:90:1E:ED:4F:E3:F7:4D:5E:27:5F:1B:50:00:01:29:08:96:45:5A:D0:03:84:22:EF:1A:C6",
];

export const publicOrigin = (host: string | null, proto: string | null) =>
  !host || host.endsWith(".vercel.app") ? SITE : `${proto ?? "http"}://${host}`;

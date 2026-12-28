// Fabrique la vidéo de présentation avec Chrome, sans autre logiciel.
//   node play-store/video/creer.mjs                      la vidéo, dans play-store/video
//   node play-store/video/creer.mjs images 5,12.5 <dossier>    des images fixes
//   node play-store/video/creer.mjs controle 5,12.5 <dossier>  relit la vidéo finie
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { availableParallelism, tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ici = dirname(fileURLToPath(import.meta.url)), racine = join(ici, "../..");
const [mode = "rendu", temps = "1", dossier = ici] = process.argv.slice(2);
const police = (p) => createRequire(import.meta.url).resolve(p);
const chrome = [process.env.CHROME, "C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome"].find((p) => p && existsSync(p));
if (!chrome) throw new Error("Chrome est introuvable : indique son chemin dans la variable CHROME.");

const fichiers = {
  "/": [join(ici, "scene.html"), "text/html"], "/musique.js": [join(ici, "musique.js"), "text/javascript"], "/mp4.js": [join(ici, "mp4.js"), "text/javascript"],
  "/video.mp4": [join(ici, "ryzelfit-promo.mp4"), "video/mp4"],
  "/polices/titre.woff2": [police("@fontsource-variable/texturina/files/texturina-latin-wght-normal.woff2"), "font/woff2"],
  "/polices/corps-400.woff2": [police("@fontsource/alegreya-sans/files/alegreya-sans-latin-400-normal.woff2"), "font/woff2"],
  "/polices/corps-700.woff2": [police("@fontsource/alegreya-sans/files/alegreya-sans-latin-700-normal.woff2"), "font/woff2"],
};
await mkdir(dossier, { recursive: true });
const attentes = new Map(), parties = [];
const serveur = createServer(async (req, res) => {
  try {
    const { pathname, search } = new URL(req.url, "http://localhost");
    if (req.method === "POST") {
      const l = []; for await (const b of req) l.push(b); const corps = Buffer.concat(l);
      if (pathname === "/sortie/fin") attentes.get(decodeURIComponent(search.slice(1)))?.(corps.toString());
      else if (pathname.startsWith("/partie/")) parties[+basename(pathname)] = corps; else await writeFile(join(dossier, basename(pathname)), corps);
      return res.end();
    }
    if (pathname === "/logo.json") {
      const s = await readFile(join(racine, "components/logo.tsx"), "utf8");
      return res.setHeader("content-type", "application/json").end(JSON.stringify(Object.fromEntries(["FLAMME", "CASQUE"].map((n) => [n, s.match(new RegExp(`const ${n} = "([^"]+)"`))[1]]))));
    }
    if (pathname.startsWith("/partie/")) return res.end(parties[+basename(pathname)]);
    const [f, type] = pathname.startsWith("/images/") ? [join(racine, "play-store/images", basename(pathname)), "image/png"] : fichiers[pathname] ?? [];
    if (!f) return res.writeHead(404).end();
    const corps = await readFile(f), m = /bytes=(\d+)-(\d*)/.exec(req.headers.range ?? "");
    if (!m) return res.writeHead(200, { "content-type": type, "accept-ranges": "bytes" }).end(corps);
    const a = +m[1], b = m[2] ? +m[2] : corps.length - 1;
    res.writeHead(206, { "content-type": type, "content-range": `bytes ${a}-${b}/${corps.length}` }).end(corps.subarray(a, b + 1));
  } catch (e) { res.writeHead(500).end(String(e)); }
});
await new Promise((r) => serveur.listen(0, "127.0.0.1", r));
/** Ouvre une page dans son propre Chrome et attend qu'elle ait fini. */
async function page(requete) {
  const profil = await mkdtemp(join(tmpdir(), "ryzelfit-video-"));
  const fin = new Promise((r) => attentes.set(requete, r));
  const p = spawn(chrome, ["--headless=new", `--user-data-dir=${profil}`, "--no-first-run", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", `http://127.0.0.1:${serveur.address().port}/?${requete}`], { stdio: "ignore" });
  const ferme = new Promise((r) => p.on("exit", r)), limite = setTimeout(() => attentes.get(requete)("ERREUR : plus de 10 minutes"), 6e5);
  const etat = await Promise.race([fin, ferme.then(() => "ERREUR : Chrome s'est fermé")]);
  clearTimeout(limite); p.kill(); await ferme;
  await rm(profil, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }).catch(() => {});
  if (etat !== "ok") throw new Error(etat);
}
try {
  if (mode === "rendu") { // quatre parties au plus, en laissant la moitié du processeur libre
    const n = Math.max(1, Math.min(4, availableParallelism() >> 1));
    await Promise.all(Array.from({ length: n }, (_, k) => page(`partie=${k},${n}`)));
    await page(`rendu=${n}`);
  } else await page(`${mode}=${temps}`);
  console.log("Terminé :", dossier);
} catch (e) { console.error(e.message); process.exitCode = 1; }
serveur.close(); serveur.closeAllConnections();

// Affiche les notifications, et une page de secours quand le réseau manque.
const CACHE = "ryzelfit-hors-ligne";
const OFFLINE = "/hors-ligne";
const pathOf = (url) => { const u = new URL(url, self.location.origin); return u.pathname + u.search; };

/** Garde la page hors ligne avec ses scripts et ses polices. Aucune page de joueur n'est gardée. */
async function keepOffline() {
  const page = await fetch(OFFLINE, { cache: "no-store" });
  if (!page.ok || page.redirected) throw new Error("page hors ligne indisponible");
  const assets = new Set((await page.clone().text()).match(/\/_next\/static\/[^"'\\\s<>)]+/g));
  const cache = await caches.open(CACHE);
  const known = new Set((await cache.keys()).map((r) => pathOf(r.url)));
  await cache.addAll([...assets].filter((a) => !known.has(a)));
  for (const css of [...assets].filter((a) => a.split("?")[0].endsWith(".css"))) {
    const text = await (await cache.match(css)).text();
    // Seulement l'alphabet latin : les autres variantes ne servent pas en français.
    for (const [, url] of text.matchAll(/url\(["']?([^"')]+latin-(?!ext)[^"')]+\.woff2[^"')]*)/g)) {
      const font = pathOf(new URL(url, new URL(css, self.location.origin)));
      assets.add(font);
      if (!known.has(font)) await cache.add(font);
    }
  }
  // La page en dernier : elle ne remplace l'ancienne que si tout le reste est arrivé.
  await cache.put(OFFLINE, page);
  for (const path of known) if (path !== OFFLINE && !assets.has(path)) await cache.delete(path);
}

self.addEventListener("install", (event) => {
  self.skipWaiting();
  // Un échec ici ne doit pas empêcher les notifications : la page sera gardée à la prochaine visite.
  event.waitUntil(keepOffline().catch(console.error));
});
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (request.mode === "navigate") {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        // Après une mise à jour du site, la page de secours suit.
        if (url.pathname === "/") event.waitUntil(keepOffline().catch(() => {}));
        return response;
      } catch (error) {
        const page = await caches.match(OFFLINE);
        if (!page) throw error;
        return url.pathname === OFFLINE ? page : Response.redirect(OFFLINE, 302);
      }
    })());
  } else if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(fetch(request).catch(async (error) => {
      const kept = await caches.match(request);
      if (kept) return kept;
      throw error;
    }));
  }
});

self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data.json(); } catch { /* message illisible : texte par défaut */ }
  event.waitUntil(self.registration.showNotification(data.title || "RYZELFit", {
    body: data.body || "Du nouveau t'attend.", icon: "/icon-192.png", tag: data.tag || "ryzelfit", renotify: true, lang: "fr",
    data: { url: data.url || "/" },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data.url, self.location.origin);
  if (target.origin !== self.location.origin) return;
  event.waitUntil((async () => {
    const pages = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    // Ne pas interrompre un joueur en train de se filmer.
    const page = pages.find((p) => !new URL(p.url).pathname.startsWith("/filmer"));
    if (page) {
      await page.focus();
      // Impossible si la page n'est pas encore contrôlée : on ouvre alors une fenêtre.
      try { return await page.navigate(target.href); } catch { /* suite */ }
    }
    return self.clients.openWindow(target.href);
  })());
});

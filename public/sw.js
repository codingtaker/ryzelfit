// Affiche les notifications et ouvre la bonne page. Aucune mise en cache.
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

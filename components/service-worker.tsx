"use client";

import { useEffect } from "react";

/** Garde la page hors ligne dès la première visite. En développement, elle gênerait les mises à jour. */
export function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(console.error);
  }, []);
  return null;
}

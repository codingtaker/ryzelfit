"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

const clear = () => document.querySelectorAll("[data-tap]").forEach((e) => e.removeAttribute("data-tap"));

/** Marque le dernier bouton ou lien touché. globals.css y fait tourner une roue tant que l'action est en cours. */
export function TapMark() {
  const path = usePathname();
  useEffect(clear, [path]);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const mark = (e: MouseEvent) => {
      clear();
      clearTimeout(timer);
      const target = e.target instanceof Element ? e.target.closest("button, a.btn, a.lien") : null;
      if (target instanceof HTMLAnchorElement) {
        // Seulement les liens qui mènent à une autre page du site, dans cette fenêtre.
        if (e.button || e.ctrlKey || e.metaKey || e.shiftKey || target.target === "_blank"
          || target.origin !== location.origin || target.pathname === location.pathname) return;
        timer = setTimeout(clear, 15_000);
      }
      target?.setAttribute("data-tap", "");
    };
    document.addEventListener("click", mark, true);
    window.addEventListener("pageshow", clear);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("click", mark, true);
      window.removeEventListener("pageshow", clear);
    };
  }, []);
  return null;
}

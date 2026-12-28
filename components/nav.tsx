"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const TABS = [
  { href: "/", label: "Quêtes", d: "M6 3h12v18l-6-4-6 4zM9 8h6M9 12h6" },
  { href: "/quetes/nouvelle", label: "Créer", d: "M12 5v14M5 12h14" },
  { href: "/allies", label: "Alliés", d: "M8 11a3 3 0 100-6 3 3 0 000 6zM16 11a3 3 0 100-6 3 3 0 000 6zM2 20c0-4 3-6 6-6s6 2 6 6M14 14.500c4-1.500 8 1 8 5.500" },
  { href: "/arene", label: "Arène", d: "M4 3l12 12M20 3L8 15M5 14l5 5M19 14l-5 5M7.500 16.500L4 20M16.500 16.500L20 20" },
  { href: "/profil", label: "Profil", d: "M12 2l8 4v7c0 5-4 7-8 9-4-2-8-4-8-9V6z" },
];

export function Nav({ allies, arena }: { allies: number; arena: number }) {
  const path = usePathname();
  // L'onglet touché s'allume tout de suite, sans attendre que la page arrive.
  const [tapped, setTapped] = useState<string | null>(null);
  useEffect(() => setTapped(null), [path]);
  const shown = tapped ?? path;
  return (
    <nav aria-label="Navigation principale" className="fixed inset-x-0 bottom-0 z-10 border-t border-joint bg-nuit pb-[min(env(safe-area-inset-bottom),.75rem)]">
      <ul className="mx-auto grid max-w-lg grid-cols-5">
        {TABS.map((t) => {
          const active = shown === t.href;
          const count = t.href === "/allies" ? allies : t.href === "/arene" ? arena : 0;
          return (
            <li key={t.href}>
              <Link href={t.href} aria-current={path === t.href ? "page" : undefined}
                onClick={(e) => { if (!e.ctrlKey && !e.metaKey && !e.shiftKey) setTapped(t.href); }}
                className={`relative grid min-h-16 touch-manipulation select-none place-items-center content-center gap-0.5 text-base active:bg-dalle ${active ? "text-laiton" : "text-cendre"}`}>
                <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={t.d} /></svg>
                {t.label}
                {count > 0 && (
                  <span className="absolute left-1/2 top-1 ml-2 grid h-6 min-w-6 place-items-center rounded-full bg-braise px-1 text-sm font-bold text-white">
                    {count}<span className="sr-only"> en attente de ta réponse</span>
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

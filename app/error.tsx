"use client";

import { Beacon } from "@/components/beacon";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto grid min-h-dvh max-w-md content-center justify-items-center gap-3 px-6 py-10 text-center">
      <Beacon />
      <h1 className="mt-2 text-4xl">La page n'a pas pu s'ouvrir</h1>
      <p className="max-w-xs text-cendre">Vérifie ta connexion internet, puis réessaie.</p>
      <button className="btn btn-braise mt-3 w-full" onClick={reset}>Réessayer</button>
    </main>
  );
}

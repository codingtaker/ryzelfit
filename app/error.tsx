"use client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto grid max-w-md gap-4 p-6 pt-24">
      <h1 className="text-4xl">La page n'a pas pu s'ouvrir</h1>
      <p>Vérifie ta connexion internet, puis réessaie.</p>
      <button className="btn btn-braise" onClick={reset}>Réessayer</button>
    </main>
  );
}

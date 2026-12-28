/** S'affiche dès l'appui sur un onglet, le temps que la page arrive. */
export default function Loading() {
  return (
    <div role="status" className="grid gap-6 motion-safe:animate-pulse">
      <span className="sr-only">Chargement</span>
      <div className="h-10 w-2/3 rounded bg-dalle" />
      <div className="h-5 w-1/2 rounded bg-dalle" />
      {[0, 1, 2].map((i) => <div key={i} className="contrat h-40" />)}
    </div>
  );
}

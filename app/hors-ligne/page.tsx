"use client";

import { useCallback, useEffect, useState } from "react";
import { Recorder } from "@/app/filmer/[id]/recorder";
import { Beacon } from "@/components/beacon";
import { Outbox, useParcels } from "@/components/outbox";
import { readDay, type DaySnapshot } from "@/lib/outbox";

/** Page gardée par le téléphone, affichée quand le site est injoignable. */
export default function Page() {
  const [day, setDay] = useState<DaySnapshot | null>(null);
  const [quest, setQuest] = useState<DaySnapshot["quests"][number]>();
  const [checking, setChecking] = useState(false);
  const [failed, setFailed] = useState(false);
  const parcels = useParcels(day?.userId);

  useEffect(() => setDay(readDay()), []);

  const retry = useCallback(async () => {
    setChecking(true);
    try {
      // navigator.onLine ment souvent : seule une vraie réponse du site compte.
      const r = await fetch("/icon-192.png", { method: "HEAD", cache: "no-store" });
      if (r.ok) return location.replace("/");
    } catch { /* toujours coupé */ }
    setChecking(false);
  }, []);
  useEffect(() => {
    // Ne pas quitter la page pendant que le joueur se filme.
    if (quest) return;
    retry();
    const timer = setInterval(retry, 20_000);
    window.addEventListener("online", retry);
    return () => { clearInterval(timer); window.removeEventListener("online", retry); };
  }, [quest, retry]);

  if (quest && day) return <Recorder kind="quete" offline onLeave={() => setQuest(undefined)} userId={day.userId} targetId={quest.id} title={quest.title}
    goal={quest.goal} unit={quest.unit} total={quest.total} gesture={day.gesture} friends={day.friends} />;

  const fresh = !!day && day.date === new Intl.DateTimeFormat("en-CA", { timeZone: day.timezone }).format(new Date());
  const left = fresh ? day.quests.filter((q) => !parcels.some((p) => p.targetId === q.id && !p.error)) : [];
  return (
    <main className="mx-auto grid min-h-dvh max-w-md content-center gap-6 px-6 py-10">
      <header className="grid justify-items-center gap-3 text-center">
        <Beacon searching />
        <h1 className="mt-2 text-4xl">Pas de réseau</h1>
        <p className="max-w-xs text-cendre">{left.length ? "Tu peux quand même te filmer. Ta vidéo partira quand le réseau reviendra. Pense à rouvrir RYZELFit avant minuit."
        : "Vérifie ton wifi ou tes données mobiles. RYZELFit revient tout seul dès que le réseau répond."}</p>
      </header>
      {day && <Outbox userId={day.userId} paused />}
      {left.length > 0 && <div className="grid gap-3">
        {left.map((q) => (
          <article key={q.id} className="contrat p-4 pl-5">
            <h2 className="break-words text-2xl">{q.title}</h2>
            <p className="mt-1 text-xl">{q.goal}</p>
            {q.instruction && <p className="mt-2 text-cendre">{q.instruction}</p>}
            <button className="btn btn-braise mt-4 w-full" onClick={() => setQuest(q)}>Me filmer</button>
          </article>
        ))}
      </div>}
      <div className="grid justify-items-center gap-3 text-center">
        <button className={`btn w-full ${left.length ? "btn-pierre" : "btn-braise"}`} disabled={checking}
          onClick={async () => { setFailed(false); await retry(); setFailed(true); }}>{checking ? "Recherche du réseau…" : "Réessayer"}</button>
        {/* Place réservée : le message ne fait pas bouger la page. */}
        <p role="status" className="min-h-7 text-cendre">{failed && !checking && "Toujours pas de réseau."}</p>
      </div>
    </main>
  );
}

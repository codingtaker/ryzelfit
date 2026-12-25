"use client";

import { useCallback, useEffect, useState } from "react";
import { Recorder } from "@/app/filmer/[id]/recorder";
import { Logo } from "@/components/logo";
import { Outbox, useParcels } from "@/components/outbox";
import { readDay, type DaySnapshot } from "@/lib/outbox";

/** Page gardée par le téléphone, affichée quand le site est injoignable. */
export default function Page() {
  const [day, setDay] = useState<DaySnapshot | null>(null);
  const [quest, setQuest] = useState<DaySnapshot["quests"][number]>();
  const [checking, setChecking] = useState(false);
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
    <main className="mx-auto max-w-lg px-5 py-10">
      <Logo />
      <h1 className="mt-5 text-4xl">Pas de réseau</h1>
      <p className="mb-6 mt-2 text-cendre">{left.length ? "Tu peux quand même te filmer. Ta vidéo partira quand le réseau reviendra. Pense à rouvrir RYZELFit avant minuit."
        : "RYZELFit revient tout seul dès que tu es reconnecté."}</p>
      {day && <Outbox userId={day.userId} paused />}
      <div className="grid gap-3">
        {left.map((q) => (
          <article key={q.id} className="contrat p-4 pl-5">
            <h2 className="break-words text-2xl">{q.title}</h2>
            <p className="mt-1 text-xl">{q.goal}</p>
            {q.instruction && <p className="mt-2 text-cendre">{q.instruction}</p>}
            <button className="btn btn-braise mt-4 w-full" onClick={() => setQuest(q)}>Me filmer</button>
          </article>
        ))}
      </div>
      <button className="btn btn-pierre mt-6 w-full" disabled={checking} onClick={retry}>{checking ? "Recherche du réseau…" : "Réessayer"}</button>
    </main>
  );
}

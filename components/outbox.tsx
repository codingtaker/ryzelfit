"use client";

import { useCallback, useEffect, useState } from "react";
import { dropParcel, flushParcels, forgetDevice, listParcels, OUTBOX_EVENT, saveDay, type DaySnapshot, type Parcel } from "@/lib/outbox";

export function useParcels(userId: string | undefined) {
  const [parcels, setParcels] = useState<Parcel[]>([]);
  useEffect(() => {
    if (!userId) return;
    const read = () => { listParcels(userId).then(setParcels, () => setParcels([])); };
    read();
    window.addEventListener(OUTBOX_EVENT, read);
    return () => window.removeEventListener(OUTBOX_EVENT, read);
  }, [userId]);
  return parcels;
}

/** Vidéos en attente. `paused` : on les montre sans les envoyer (page hors ligne). */
export function Outbox({ userId, paused }: { userId: string; paused?: boolean }) {
  const parcels = useParcels(userId);
  const [busy, setBusy] = useState(false);
  const waiting = parcels.some((p) => !p.error);

  const flush = useCallback(async () => {
    if (!navigator.onLine) return;
    setBusy(true);
    await flushParcels(userId).catch(console.error);
    setBusy(false);
  }, [userId]);

  useEffect(() => {
    if (paused || !waiting) return;
    const visible = () => { if (document.visibilityState === "visible") flush(); };
    flush();
    const timer = setInterval(visible, 60_000);
    window.addEventListener("online", flush);
    document.addEventListener("visibilitychange", visible);
    return () => {
      clearInterval(timer);
      window.removeEventListener("online", flush);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [paused, waiting, flush]);

  if (!parcels.length) return null;
  return (
    <section aria-label="Vidéos à envoyer" className="mb-6 grid gap-3">
      {parcels.map((p) => (
        <div key={p.id} role="status" className={`border-l-4 pl-4 ${p.error ? "border-sang" : "border-laiton"}`}>
          <p><b>{p.title}</b> : {p.error ? `ta vidéo n'a pas été acceptée. ${p.error}`
            : busy ? "envoi de ta vidéo…" : "ta vidéo est gardée sur ce téléphone. Elle partira dès que le réseau revient."}</p>
          <div className="flex gap-6">
            {!p.error && !paused && <button className="lien" disabled={busy} onClick={flush}>Envoyer maintenant</button>}
            {(p.error || !busy) && <button className="lien text-cendre" onClick={() => {
              if (p.error || confirm("Supprimer cette vidéo ? Elle n'a pas encore été envoyée.")) dropParcel(p.id);
            }}>{p.error ? "Compris" : "Supprimer"}</button>}
          </div>
        </div>
      ))}
    </section>
  );
}

export function SaveDay({ day }: { day: DaySnapshot }) {
  useEffect(() => saveDay(day), [day]);
  return null;
}

export function ForgetDevice() {
  useEffect(() => { forgetDevice(); }, []);
  return null;
}

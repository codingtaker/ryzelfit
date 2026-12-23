"use client";

import { QRCodeSVG } from "qrcode.react";
import { useState, useTransition } from "react";
import { removeFriend, renewInvite, type Result } from "@/app/actions";
import { Message } from "./ui";

export function InviteBox({ url }: { url: string }) {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<Result>({});
  const message = `Viens t'entraîner avec moi sur RYZELFit : ${url}`;
  const copy = () => navigator.clipboard.writeText(url).then(
    () => setResult({ ok: "Lien copié." }), () => setResult({ error: "Le lien n'a pas pu être copié. Utilise WhatsApp." }));

  return (
    <section className="mt-8 grid gap-4 border-t border-joint pt-6">
      <h2 className="text-2xl">Inviter un ami</h2>
      <div className="flex items-center gap-5">
        <div className="shrink-0 rounded bg-os p-2"><QRCodeSVG value={url} size={116} bgColor="#f0efe9" fgColor="#0d1b21" title="QR code d'invitation" /></div>
        <p className="text-cendre">Il scanne ce code avec son appareil photo, ou tu lui envoies ton lien.</p>
      </div>
      <a className="btn btn-braise" href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer">Envoyer sur WhatsApp</a>
      <button className="btn btn-pierre" onClick={copy}>Copier le lien</button>
      <button className="lien justify-self-start text-cendre" disabled={pending} onClick={() => start(async () => setResult(await renewInvite()))}>Remplacer ce lien par un nouveau</button>
      <Message result={result} />
    </section>
  );
}

export function RemoveFriend({ id, name }: { id: string; name: string }) {
  const [pending, start] = useTransition();
  return (
    <button className="lien text-cendre" disabled={pending} aria-label={`Retirer ${name} de tes alliés`}
      onClick={() => { if (confirm(`Retirer ${name} de tes alliés ?`)) start(async () => { const r = await removeFriend(id); if (r.error) alert(r.error); }); }}>
      Retirer
    </button>
  );
}

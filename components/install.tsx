"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type Prompt = Event & { prompt(): Promise<{ outcome: "accepted" | "dismissed" }> };
declare global { interface Window { ryzelfitInstall?: Prompt | null } }
type State = "lecture" | "installee" | "bouton" | "iphone" | "menu";
const LATER = "ryzelfit:installer-plus-tard";

export const isApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const installed = () => matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;

function useInstall() {
  const [state, setState] = useState<State>("lecture");
  useEffect(() => {
    const read = () => setState(installed() ? "installee" : window.ryzelfitInstall ? "bouton" : isApple() ? "iphone" : "menu");
    const finished = () => { window.ryzelfitInstall = null; setState("installee"); };
    read();
    window.addEventListener("ryzelfit:installable", read);
    window.addEventListener("appinstalled", finished);
    return () => { window.removeEventListener("ryzelfit:installable", read); window.removeEventListener("appinstalled", finished); };
  }, []);
  async function install() {
    const prompt = window.ryzelfitInstall;
    if (!prompt) return;
    // Une proposition ne sert qu'une fois, acceptée ou non.
    window.ryzelfitInstall = null;
    const { outcome } = await prompt.prompt();
    setState(outcome === "accepted" ? "installee" : "menu");
  }
  return { state, install };
}

export function AppleSteps() {
  return (
    <ol className="mt-2 list-decimal pl-5">
      <li>Ouvre cette page dans Safari.</li>
      <li>Touche le bouton Partager, puis « Sur l'écran d'accueil ».</li>
      <li>Ouvre RYZELFit depuis sa nouvelle icône et connecte-toi.</li>
    </ol>
  );
}

export function InstallGuide() {
  const { state, install } = useInstall();
  return (
    <div className="mt-5">
      {state === "lecture" && <p className="text-cendre">Vérification de cet appareil…</p>}
      {state === "installee" && <p className="text-xl text-mousse">RYZELFit est installé sur cet appareil. Ouvre-le depuis son icône.</p>}
      {state === "bouton" && <button className="btn btn-braise w-full" onClick={install}>Installer RYZELFit</button>}
      {state === "iphone" && <><h2 className="text-2xl">Sur iPhone et iPad</h2><AppleSteps /></>}
      {state === "menu" && <>
        <h2 className="text-2xl">Depuis le menu du navigateur</h2>
        <ol className="mt-2 list-decimal pl-5">
          <li>Ouvre cette page dans Chrome, pas depuis WhatsApp ou Instagram.</li>
          <li>Touche le menu ⋮ en haut à droite.</li>
          <li>Choisis « Installer l'application » ou « Ajouter à l'écran d'accueil ».</li>
        </ol>
      </>}
    </div>
  );
}

/** Rappel sur l'accueil, réservé aux téléphones, que le joueur peut écarter. */
export function InstallCard() {
  const { state, install } = useInstall();
  const [show, setShow] = useState(false);
  useEffect(() => {
    try { setShow(matchMedia("(pointer: coarse)").matches && !localStorage.getItem(LATER)); } catch { /* stockage refusé */ }
  }, []);
  if (!show || state === "lecture" || state === "installee") return null;
  return (
    <section className="mt-8 border-l-4 border-laiton pl-4">
      <h2 className="text-2xl">RYZELFit sur ton écran d'accueil</h2>
      <p className="my-2">Une icône, le plein écran, et tes quêtes à portée de pouce.</p>
      <div className="flex items-center gap-6">
        {state === "bouton" ? <button className="btn btn-pierre" onClick={install}>Installer</button>
          : <Link className="btn btn-pierre" href="/installer">Voir comment faire</Link>}
        <button className="lien text-cendre" onClick={() => { try { localStorage.setItem(LATER, "1"); } catch { /* stockage refusé */ } setShow(false); }}>Non merci</button>
      </div>
    </section>
  );
}

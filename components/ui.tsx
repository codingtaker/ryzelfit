"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useFormStatus } from "react-dom";
import type { Result } from "@/app/actions";

export function Submit({ children, busy = "Un instant…", className = "btn-braise" }: { children: React.ReactNode; busy?: string; className?: string }) {
  const { pending } = useFormStatus();
  return <button className={`btn ${className}`} disabled={pending}>{pending ? busy : children}</button>;
}

export function Message({ result }: { result: Result }) {
  if (result.error) return <p role="alert" className="border-l-4 border-sang pl-3 text-os">{result.error}</p>;
  if (result.ok) return <p role="status" className="border-l-4 border-mousse pl-3 text-os">{result.ok}</p>;
  return null;
}

/** Recharge les données quand on revient sur l'application. */
export function RefreshOnFocus() {
  const router = useRouter();
  useEffect(() => {
    const refresh = () => { if (document.visibilityState === "visible") router.refresh(); };
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, [router]);
  return null;
}

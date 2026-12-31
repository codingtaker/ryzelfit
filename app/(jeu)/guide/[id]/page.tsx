import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Figure } from "@/components/figure";
import { topOf } from "@/lib/figure";
import { GUIDES, hasGuide } from "@/lib/guide";
import { requirePlayer } from "@/lib/player";

export const metadata: Metadata = { title: "Guide des exercices" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!hasGuide(id)) notFound();
  const { supabase } = await requirePlayer();
  const { data, error } = await supabase.from("exercises").select("name").eq("id", id).maybeSingle<{ name: string }>();
  if (error) throw new Error(error.message);
  if (!data) notFound();
  const guide = GUIDES[id], top = topOf(guide.steps.map((s) => s.pose));
  return (
    <>
      <h1 className="text-4xl">{data.name}</h1>
      <p className="mt-2 text-xl">{guide.what}</p>
      <p className="mt-2 text-cendre">Ça travaille : {guide.muscles.charAt(0).toLowerCase() + guide.muscles.slice(1)}.</p>
      <ol className="mt-6 grid gap-4">
        {guide.steps.map((s, i) => (
          <li key={i} className="contrat p-4">
            <Figure pose={s.pose} top={top} label={`Étape ${i + 1}`} className="mx-auto w-full max-w-72" />
            <p className="mt-3 flex gap-3"><b className="font-titre text-2xl leading-none text-laiton">{i + 1}</b><span>{s.text}</span></p>
          </li>
        ))}
      </ol>
      <section className="mt-8">
        <h2 className="text-2xl">À éviter</h2>
        <ul className="mt-2 list-disc pl-5">{guide.mistakes.map((m) => <li key={m}>{m}</li>)}</ul>
      </section>
      <section className="mt-6 border-l-4 border-laiton pl-4">
        <h2 className="text-2xl">Trop dur ?</h2>
        <p className="mt-1">{guide.easier}</p>
      </section>
      <p className="mt-6 text-cendre">Arrête-toi si tu as mal. En cas de blessure ou de doute, demande l'avis d'un médecin.</p>
      <div className="mt-6 grid gap-3">
        <Link className="btn btn-braise" href={`/quetes/nouvelle?exercice=${id}`}>Créer une quête avec cet exercice</Link>
        <Link className="btn btn-pierre" href="/guide">Tous les exercices</Link>
      </div>
    </>
  );
}

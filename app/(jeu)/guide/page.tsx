import type { Metadata } from "next";
import Link from "next/link";
import { Figure } from "@/components/figure";
import { topOf } from "@/lib/figure";
import { groupOf, GROUPS } from "@/lib/gear";
import { GUIDES, hasGuide } from "@/lib/guide";
import { requirePlayer } from "@/lib/player";

export const metadata: Metadata = { title: "Guide des exercices" };

export default async function Page() {
  const { supabase } = await requirePlayer();
  const { data, error } = await supabase.from("exercises").select("id, name, equipment, skill").order("name").returns<{ id: string; name: string; equipment: string; skill: boolean }[]>();
  if (error) throw new Error(error.message);
  return (
    <>
      <h1 className="text-4xl">Guide des exercices</h1>
      <p className="mt-2 text-cendre">Un nom ne te dit rien ? Touche-le pour voir le geste, étape par étape.</p>
      {GROUPS.map(([gear, label]) => {
        const list = data.filter((e) => groupOf(e) === gear && hasGuide(e.id));
        return list.length > 0 && (
          <section key={gear} className="mt-8">
            <h2 className="text-2xl">{label}</h2>
            <ul className="mt-3 grid grid-cols-2 gap-3">
              {list.map((e) => {
                // La deuxième étape montre le geste, la première n'est souvent que la position debout.
                const pose = { ...GUIDES[e.id].steps[1].pose, arrow: undefined };
                return (
                  <li key={e.id}>
                    <Link href={`/guide/${e.id}`} className="contrat grid h-full content-between gap-2 p-3">
                      <Figure pose={pose} top={Math.min(-172, topOf([pose]))} label="" className="w-full" />
                      <b className="text-center leading-tight">{e.name}</b>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </>
  );
}

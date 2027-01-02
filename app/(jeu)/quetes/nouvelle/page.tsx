import Link from "next/link";
import { getFriends, openDay, requirePlayer } from "@/lib/player";
import { QuestForm, type Exercise } from "./form";

export default async function Page({ searchParams }: { searchParams: Promise<{ exercice?: string }> }) {
  const { exercice } = await searchParams;
  const { supabase, me } = await requirePlayer();
  const [friends, { today }, { data: exercises, error }] = await Promise.all([
    getFriends(), openDay(), supabase.from("exercises").select("id, name, unit, equipment, skill").order("name").returns<Exercise[]>(),
  ]);
  if (error) throw new Error(error.message);
  return (
    <>
      <h1 className="text-4xl">Créer une quête</h1>
      <p className="mt-2"><Link className="lien" href="/guide">Voir le guide des exercices</Link></p>
      <QuestForm exercises={exercises} initial={exercises.find((e) => e.id === exercice)} today={today} level={me.level} players={[{ id: me.id, name: "Moi" }, ...friends.map((f) => ({ id: f.id, name: f.username! }))]} />
    </>
  );
}

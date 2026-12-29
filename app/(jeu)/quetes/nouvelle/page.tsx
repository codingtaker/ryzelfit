import { getFriends, openDay, requirePlayer } from "@/lib/player";
import { QuestForm, type Exercise } from "./form";

export default async function Page() {
  const { supabase, me } = await requirePlayer();
  const [friends, { today }, { data: exercises, error }] = await Promise.all([
    getFriends(), openDay(), supabase.from("exercises").select("id, name, unit, equipment").order("name").returns<Exercise[]>(),
  ]);
  if (error) throw new Error(error.message);
  return (
    <>
      <h1 className="text-4xl">Créer une quête</h1>
      <QuestForm exercises={exercises} today={today} level={me.level} players={[{ id: me.id, name: "Moi" }, ...friends.map((f) => ({ id: f.id, name: f.username! }))]} />
    </>
  );
}

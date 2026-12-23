import { redirect } from "next/navigation";
import type { Level, Unit } from "@/lib/game";
import { getFriends, requirePlayer } from "@/lib/player";
import { VersusForm } from "./form";

type Row = { id: string; name: string; unit: Unit; exercise_goals: { level: Level; daily: number }[] };

export default async function Page() {
  const { supabase, me } = await requirePlayer();
  const [friends, { data, error }] = await Promise.all([
    getFriends(),
    supabase.from("exercises").select("id, name, unit, exercise_goals!inner(level, daily)").order("name").returns<Row[]>(),
  ]);
  if (error) throw new Error(error.message);
  if (!friends.length) redirect("/arene");
  return (
    <>
      <h1 className="text-4xl">Lancer un versus</h1>
      <VersusForm level={me.level} friends={friends.map((f) => ({ id: f.id, name: f.username!, level: f.level }))}
        exercises={data.map((e) => ({ id: e.id, name: e.name, unit: e.unit,
          daily: Object.fromEntries(e.exercise_goals.map((g) => [g.level, g.daily])) as Record<Level, number> }))} />
    </>
  );
}

import { redirect } from "next/navigation";
import { getFriends, openDay, requirePlayer } from "@/lib/player";
import { goal, type Quest } from "@/lib/game";
import { moveOf } from "@/lib/pose";
import { Recorder } from "./recorder";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, me } = await requirePlayer();
  const [{ data: quest }, friends, day] = await Promise.all([
    supabase.from("quests").select("*").eq("id", id).eq("user_id", me.id).maybeSingle<Quest>(), getFriends(), openDay(),
  ]);
  if (!quest || !friends.length || !["a_faire", "refusee"].includes(quest.status)) redirect("/");
  return <Recorder kind="quete" userId={me.id} targetId={quest.id} title={quest.title} goal={goal(quest)} unit={quest.unit}
    total={quest.sets * quest.target} gesture={day.gesture} move={quest.unit === "reps" ? moveOf(quest.exercise_id, quest.title) : null} friends={friends.map((f) => ({ id: f.id, name: f.username! }))} />;
}

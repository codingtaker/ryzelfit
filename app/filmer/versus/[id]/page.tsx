import { redirect } from "next/navigation";
import { Recorder } from "@/app/filmer/[id]/recorder";
import { days, UNITS, type Versus } from "@/lib/game";
import { moveOf } from "@/lib/pose";
import { openDay, requirePlayer } from "@/lib/player";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, me } = await requirePlayer();
  const [{ data: v }, day] = await Promise.all([
    supabase.from("challenges").select("*, exercises(name, unit, instruction), challenge_members(user_id, goal, total, percent)")
      .eq("id", id).maybeSingle<Versus>(),
    openDay(),
  ]);
  if (!v || v.status !== "en_cours" || Date.parse(v.ends_at!) <= Date.now()) redirect("/arene");
  const mine = v.challenge_members.find((m) => m.user_id === me.id)!;
  const unit = UNITS[v.exercises.unit];
  return <Recorder kind="versus" userId={me.id} targetId={v.id} title={v.exercises.name} unit={v.exercises.unit} move={moveOf(v.exercise_id, v.exercises.name, v.exercises.unit)} gesture={day.gesture}
    goal={v.mode === "equitable" ? `${mine.total} sur ${mine.goal} ${unit}, versus de ${days(v.days)}` : `${mine.total} ${unit} au compteur, versus de ${days(v.days)}`} />;
}

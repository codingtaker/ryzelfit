import { redirect } from "next/navigation";
import type { Boss, Level } from "@/lib/game";
import { getFriends, requirePlayer } from "@/lib/player";
import { RaidForm } from "./form";

export default async function Page() {
  const { supabase, me } = await requirePlayer();
  const [friends, { data: bosses, error }, { data: levels, error: e2 }] = await Promise.all([
    getFriends(),
    supabase.from("raid_bosses").select("id, name, factor").order("position").returns<Boss[]>(),
    supabase.from("raid_levels").select("level, daily").returns<{ level: Level; daily: number }[]>(),
  ]);
  if (error || e2) throw new Error((error ?? e2)!.message);
  if (!friends.length) redirect("/arene");
  const daily = (level: Level) => levels!.find((l) => l.level === level)!.daily;
  return (
    <>
      <h1 className="text-4xl">Lancer un raid</h1>
      <RaidForm mine={daily(me.level)} bosses={bosses!} friends={friends.map((f) => ({ id: f.id, name: f.username!, daily: daily(f.level) }))} />
    </>
  );
}

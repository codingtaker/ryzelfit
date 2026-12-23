import { getFriends, openDay, requirePlayer } from "@/lib/player";
import { QuestForm } from "./form";

export default async function Page() {
  const { me } = await requirePlayer();
  const [friends, { today }] = await Promise.all([getFriends(), openDay()]);
  return (
    <>
      <h1 className="text-4xl">Créer une quête</h1>
      <QuestForm today={today} level={me.level} players={[{ id: me.id, name: "Moi" }, ...friends.map((f) => ({ id: f.id, name: f.username! }))]} />
    </>
  );
}

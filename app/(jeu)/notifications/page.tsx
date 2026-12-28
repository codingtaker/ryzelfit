import { PushSettings, PushSwitch } from "@/components/push-actions";
import type { NotificationSettings } from "@/lib/game";
import { requirePlayer } from "@/lib/player";
import { pushConfigured, pushKey } from "@/lib/push";

const DEFAULTS: NotificationSettings = { quests: true, proofs: true, flame: true, versus: true, nudges: true, quiet_start: 22, quiet_end: 7 };

export default async function Page() {
  const { supabase, me } = await requirePlayer();
  const [devices, settings] = await Promise.all([
    supabase.from("push_subscriptions").select("endpoint").eq("user_id", me.id),
    supabase.from("notification_settings").select("quests, proofs, flame, versus, nudges, quiet_start, quiet_end").eq("user_id", me.id).maybeSingle<NotificationSettings>(),
  ]);
  for (const { error } of [devices, settings]) if (error) throw new Error(error.message);
  return (
    <>
      <h1 className="text-4xl">Notifications</h1>
      <p className="mt-1 text-cendre">Trois par jour au maximum, jamais la nuit.</p>
      {pushConfigured() ? <>
        <PushSwitch userId={me.id} publicKey={pushKey()!} endpoints={devices.data!.map((d) => d.endpoint)} />
        <PushSettings settings={settings.data ?? DEFAULTS} />
      </> : <p className="mt-4">Elles ne sont pas encore disponibles.</p>}
    </>
  );
}

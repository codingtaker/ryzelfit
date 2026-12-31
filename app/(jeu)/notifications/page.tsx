import { PushSettings, PushSwitch } from "@/components/push-actions";
import type { NotificationSettings } from "@/lib/game";
import { requirePlayer } from "@/lib/player";
import { pushConfigured, pushKey } from "@/lib/push";

const DEFAULTS: NotificationSettings = { quests: true, proofs: true, flame: true, versus: true, nudges: true, quiet_start: 22, quiet_end: 7 };

export default async function Page() {
  const { supabase, me } = await requirePlayer();
  const [devices, settings, last] = await Promise.all([
    supabase.from("push_subscriptions").select("endpoint").eq("user_id", me.id),
    supabase.from("notification_settings").select("quests, proofs, flame, versus, nudges, quiet_start, quiet_end").eq("user_id", me.id).maybeSingle<NotificationSettings>(),
    supabase.rpc("last_reminder_check"),
  ]);
  const seen = last.data ? Date.parse(last.data as string) : 0;
  for (const { error } of [devices, settings, last]) if (error) throw new Error(error.message);
  return (
    <>
      <h1 className="text-4xl">Notifications</h1>
      <p className="mt-1 text-cendre">Cinq par jour au maximum, jamais la nuit. Une fois ta quête faite, les rappels s'arrêtent.</p>
      {pushConfigured() ? <>
        <PushSwitch userId={me.id} publicKey={pushKey()!} endpoints={devices.data!.map((d) => d.endpoint)} />
        <PushSettings settings={settings.data ?? DEFAULTS} />
        <p className="mt-6 text-base text-cendre">{seen
          ? `Dernier passage des rappels automatiques : ${new Intl.DateTimeFormat("fr-FR", { timeZone: me.timezone, day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }).format(seen)}.`
          : "Les rappels automatiques ne sont pas encore passés."}</p>
      </> : <p className="mt-4">Elles ne sont pas encore disponibles.</p>}
    </>
  );
}

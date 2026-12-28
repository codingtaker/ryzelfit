import { Nav } from "@/components/nav";
import { Outbox } from "@/components/outbox";
import { PushInvite } from "@/components/push-actions";
import { RefreshOnFocus } from "@/components/ui";
import { getRequests, requirePlayer } from "@/lib/player";
import { pushConfigured, pushKey } from "@/lib/push";

export default async function Layout({ children }: { children: React.ReactNode }) {
  const { supabase, me } = await requirePlayer();
  const [proofs, versusProofs, invitations, calls, requests, devices] = await Promise.all([
    supabase.from("proofs").select("id", { count: "exact", head: true }).eq("reviewer_id", me.id).eq("status", "en_attente"),
    supabase.from("challenge_proofs").select("id", { count: "exact", head: true }).eq("reviewer_id", me.id).eq("status", "en_attente"),
    supabase.from("challenges").select("id", { count: "exact", head: true }).neq("created_by", me.id).eq("status", "propose")
      .gt("created_at", new Date(Date.now() - 48 * 36e5).toISOString()),
    supabase.from("raid_members").select("raid_id, raids!inner(status)", { count: "exact", head: true }).eq("user_id", me.id).eq("answer", "invite")
      .eq("raids.status", "recrute").gt("raids.created_at", new Date(Date.now() - 48 * 36e5).toISOString()),
    getRequests(),
    supabase.from("push_subscriptions").select("endpoint").eq("user_id", me.id),
  ]);
  return (
    <>
      <main className="mx-auto max-w-lg px-5 pb-28 pt-6"><Outbox userId={me.id} />{children}</main>
      <Nav allies={(proofs.count ?? 0) + requests.filter((r) => !r.sent).length} arena={(versusProofs.count ?? 0) + (invitations.count ?? 0) + (calls.count ?? 0)} />
      {pushConfigured() && devices.data && <PushInvite userId={me.id} publicKey={pushKey()!} endpoints={devices.data.map((d) => d.endpoint)} />}
      <RefreshOnFocus />
    </>
  );
}

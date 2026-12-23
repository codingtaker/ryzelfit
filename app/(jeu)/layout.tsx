import { Nav } from "@/components/nav";
import { RefreshOnFocus } from "@/components/ui";
import { requirePlayer } from "@/lib/player";

export default async function Layout({ children }: { children: React.ReactNode }) {
  const { supabase, me } = await requirePlayer();
  const { count } = await supabase.from("proofs").select("id", { count: "exact", head: true })
    .eq("reviewer_id", me.id).eq("status", "en_attente");
  return (
    <>
      <main className="mx-auto max-w-lg px-5 pb-28 pt-6">{children}</main>
      <Nav pending={count ?? 0} />
      <RefreshOnFocus />
    </>
  );
}

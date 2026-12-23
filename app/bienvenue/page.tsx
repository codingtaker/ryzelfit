import { redirect } from "next/navigation";
import { getUserId } from "@/lib/player";
import { supabaseServer } from "@/lib/supabase/server";
import { safeNext } from "@/lib/game";
import { OnboardingForm } from "./form";

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const id = await getUserId();
  if (!id) redirect("/connexion");
  const supabase = await supabaseServer();
  const [{ data: profile }, { data: fitness }] = await Promise.all([
    supabase.from("profiles").select("username, level").eq("id", id).single(),
    supabase.from("fitness_profiles").select("objective, equipment, days_per_week, discomfort").eq("user_id", id).maybeSingle(),
  ]);
  return (
    <main className="mx-auto max-w-lg px-6 py-10">
      <h1 className="text-4xl">{fitness ? "Ta fiche" : "Crée ton personnage"}</h1>
      <p className="mt-3 text-cendre">Ton niveau fixe tes quêtes à venir. Le reste de ta fiche compte à partir de ta prochaine semaine de programme.</p>
      <OnboardingForm next={safeNext((await searchParams).next)} profile={profile} fitness={fitness} />
    </main>
  );
}

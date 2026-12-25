import Link from "next/link";
import { Logo } from "@/components/logo";
import { getUserId } from "@/lib/player";
import { supabaseServer } from "@/lib/supabase/server";
import { JoinForm } from "./form";

export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const supabase = await supabaseServer();
  const { data: host } = await supabase.rpc("peek_invite", { p_code: code });
  const here = encodeURIComponent(`/rejoindre/${code}`);

  let action: React.ReactNode;
  if (!host) action = <Link className="btn btn-pierre" href="/">Aller à l'accueil</Link>;
  else {
    const id = await getUserId();
    const { data: me } = id ? await supabase.from("profiles").select("onboarded_at").eq("id", id).single() : { data: null };
    if (!id) action = <Link className="btn btn-braise" href={`/connexion?next=${here}`}>Se connecter</Link>;
    else if (!me?.onboarded_at) action = <Link className="btn btn-braise" href={`/bienvenue?next=${here}`}>Créer mon personnage</Link>;
    else action = <JoinForm code={code} />;
  }
  return (
    <main className="mx-auto grid min-h-dvh max-w-md content-center gap-6 px-6">
      <Logo />
      <h1 className="text-4xl">{host ? `${host} t'attend pour s'entraîner` : "Ce lien ne marche plus"}</h1>
      <p className="text-cendre">{host
        ? `Entre alliés, on s'envoie des quêtes et on valide ses preuves en vidéo. ${host} devra accepter ta demande.`
        : "Demande un nouveau lien d'invitation à ton ami."}</p>
      {action}
    </main>
  );
}

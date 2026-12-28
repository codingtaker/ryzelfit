import Link from "next/link";
import { Logo } from "@/components/logo";
import { getUserId } from "@/lib/player";
import { supabaseServer } from "@/lib/supabase/server";
import { JoinForm } from "./form";

type State = "accord" | "demande" | "allie" | "soi";
const TEXT: Record<State, (host: string) => { title: string; hint: string }> = {
  accord: (host) => ({ title: `${host} veut s'entraîner avec toi`, hint: "Entre alliés, vous vous envoyez des quêtes et vous validez vos vidéos. Accepte seulement si tu connais cette personne." }),
  demande: (host) => ({ title: `Redevenir l'allié de ${host}`, hint: `${host} devra d'abord accepter ta demande.` }),
  allie: (host) => ({ title: `${host} est déjà ton allié`, hint: "Vous pouvez vous envoyer des quêtes et valider vos vidéos." }),
  soi: () => ({ title: "C'est ton propre lien", hint: "Envoie-le à un ami : en l'acceptant, il devient ton allié." }),
};

export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const supabase = await supabaseServer();
  const { data: invite, error } = await supabase.rpc("invite_state", { p_code: code }).maybeSingle<{ username: string; state: State }>();
  if (error) throw new Error(error.message);
  const here = encodeURIComponent(`/rejoindre/${code}`);
  const { title, hint } = invite ? TEXT[invite.state](invite.username)
    : { title: "Ce lien ne marche plus", hint: "Demande un nouveau lien d'invitation à ton ami." };

  let action: React.ReactNode;
  if (!invite) action = <Link className="btn btn-pierre" href="/">Aller à l'accueil</Link>;
  else if (invite.state === "allie" || invite.state === "soi") action = <Link className="btn btn-braise" href="/allies">Voir mes alliés</Link>;
  else {
    const id = await getUserId();
    const { data: me } = id ? await supabase.from("profiles").select("onboarded_at").eq("id", id).single() : { data: null };
    if (!id) action = <Link className="btn btn-braise" href={`/connexion?next=${here}`}>Se connecter pour accepter</Link>;
    else if (!me?.onboarded_at) action = <Link className="btn btn-braise" href={`/bienvenue?next=${here}`}>Créer mon personnage</Link>;
    else action = <>
      <JoinForm code={code} label={invite.state === "accord" ? "Accepter l'invitation" : "Envoyer ma demande"} />
      <Link className="btn btn-pierre" href="/">Pas maintenant</Link>
    </>;
  }
  return (
    <main className="mx-auto grid min-h-dvh max-w-md content-center gap-6 px-6">
      <Logo />
      <h1 className="text-4xl [overflow-wrap:anywhere]">{title}</h1>
      <p className="text-cendre">{hint}</p>
      {action}
    </main>
  );
}

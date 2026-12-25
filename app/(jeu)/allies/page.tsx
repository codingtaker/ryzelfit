import { headers } from "next/headers";
import { Avatar } from "@/components/avatar";
import { FriendRequests } from "@/components/friend-requests";
import { InviteBox } from "@/components/invite";
import { FriendMenu } from "@/components/privacy-actions";
import { NudgeButton } from "@/components/motivation";
import { ProofReview } from "@/components/proof-review";
import { Flame } from "@/components/logo";
import { days, goal, levelName, nf, rankOf, type Quest, type Reward } from "@/lib/game";
import { publicOrigin } from "@/lib/site";
import { getFlames, getFriends, getRequests, openDay, requirePlayer } from "@/lib/player";

type Row = { id: string; path: string; reported: number; gesture: string; user_id: string; quests: Quest };

export default async function Page() {
  const { supabase, me } = await requirePlayer();
  const { today } = await openDay();
  const [friends, { data: invite }, { data: proofs, error }, flames, { data: ranking }, { data: nudges }, { data: rewards }, requests] = await Promise.all([
    getFriends(),
    supabase.from("invites").select("code").eq("user_id", me.id).single(),
    supabase.from("proofs").select("id, path, reported, gesture, user_id, quests(*)")
      .eq("reviewer_id", me.id).eq("status", "en_attente").order("created_at").returns<Row[]>(),
    getFlames(),
    supabase.rpc("week_ranking"),
    supabase.rpc("nudge_status"),
    supabase.from("rewards").select("id, kind, name").returns<Reward[]>(),
    getRequests(),
  ]);
  if (error) throw new Error(error.message);

  const { data: urls } = proofs.length
    ? await supabase.storage.from("preuves").createSignedUrls(proofs.map((p) => p.path), 3600) : { data: [] };
  const { data: theirs } = await supabase.from("quests").select("user_id, status, source")
    .in("user_id", friends.map((f) => f.id)).eq("quest_date", today);

  const waiting = new Map((nudges as { user_id: string; sent: boolean }[] | null)?.map((n) => [n.user_id, n.sent]));
  const h = await headers();
  const origin = publicOrigin(h.get("host"), h.get("x-forwarded-proto"));
  const progress = (id: string) => {
    const quests = theirs?.filter((q) => q.user_id === id && !(q.source === "surprise" && q.status === "a_faire")) ?? [];
    if (!quests.length) return "Rien de prévu aujourd'hui";
    return `Quêtes du jour : ${quests.filter((q) => q.status === "validee" || q.status === "en_attente").length} sur ${quests.length}`;
  };

  return (
    <>
      <h1 className="text-4xl">Tes alliés</h1>
      <FriendRequests requests={requests} />
      {proofs.length > 0 && (
        <section className="mt-6 grid gap-6">
          <h2 className="text-2xl">Preuves à valider</h2>
          {proofs.map((p, i) => (
            <ProofReview key={p.id} id={p.id} url={urls?.[i]?.signedUrl ?? null} title={p.quests.title} goal={goal(p.quests)}
              unit={p.quests.unit} reported={p.reported} gesture={p.gesture}
              name={friends.find((f) => f.id === p.user_id)?.username ?? "Un ancien allié"} />
          ))}
        </section>
      )}
      <section className="mt-8">
        {friends.length === 0 && !requests.length && <p>Pas encore d'allié. Envoie ton lien à un ami : il l'ouvre, crée son compte, et tu acceptes sa demande ici.</p>}
        <ul className="divide-y divide-joint">
          {friends.map((f) => (
            <li key={f.id} className="flex flex-wrap items-center gap-4 py-4">
              <Avatar value={f.avatar} frame={f.frame} size={f.frame ? 68 : 56} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xl font-bold">{f.username}</p>
                {f.title && <p className="text-laiton">{rewards?.find((r) => r.id === f.title)?.name}</p>}
                <p className="text-cendre">Rang {rankOf(f.xp).letter}, {levelName(f.level).toLowerCase()}, {nf.format(f.xp)} XP</p>
                <p className="text-cendre">{progress(f.id)}</p>
                <p className="mt-1 flex items-center gap-2"><Flame lit={(flames.get(f.id)?.duo ?? 0) > 0} size={22} />
                  {flames.get(f.id)?.duo ? `Flamme de duo : ${days(flames.get(f.id)!.duo)}` : "Faites tous les deux une quête pour allumer votre flamme"}</p>
              </div>
              <FriendMenu id={f.id} name={f.username!} />
              {waiting.has(f.id) && <NudgeButton id={f.id} name={f.username!} sent={waiting.get(f.id)!} />}
            </li>
          ))}
        </ul>
      </section>
      {friends.length > 0 && (
        <section className="mt-8">
          <h2 className="text-2xl">Classement de la semaine</h2>
          <ol className="mt-2 divide-y divide-joint">
            {(ranking as { user_id: string; xp: number }[] ?? []).map((r, i) => (
              <li key={r.user_id} className="flex items-baseline gap-4 py-2 text-xl">
                <span className="font-titre w-6 text-laiton">{i + 1}</span>
                <span className="self-center"><Avatar value={(r.user_id === me.id ? me : friends.find((f) => f.id === r.user_id))?.avatar ?? "flamme-braise"} size={32} /></span>
                <span className="min-w-0 grow truncate">{r.user_id === me.id ? <b>Toi</b> : friends.find((f) => f.id === r.user_id)?.username}</span>
                <span>{nf.format(r.xp)} XP</span>
              </li>
            ))}
          </ol>
          <p className="mt-1 text-cendre">Remis à zéro chaque lundi.</p>
        </section>
      )}
      <InviteBox url={`${origin}/rejoindre/${invite?.code}`} />
    </>
  );
}

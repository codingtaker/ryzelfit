import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { AvatarPicker } from "@/components/avatar-picker";
import { BadgeMark } from "@/components/badges";
import { SeasonHistory } from "@/components/seasons";
import { WithdrawProof } from "@/components/privacy-actions";
import { RewardPicker } from "@/components/motivation";
import { SignOut } from "@/components/push-actions";
import { RankSigil, XpWick } from "@/components/sigils";
import { BADGES, days, levelName, longDate, RANKS, nf, type Reward, type SeasonResult } from "@/lib/game";
import { getFlames, requirePlayer } from "@/lib/player";

type Proof = { id: string; status: string; reaction: string | null; auto_validated: boolean; purged_at: string | null; created_at: string };
type Row = Proof & { quests: { title: string } };
type VersusRow = Proof & { challenges: { exercises: { name: string } } };
const PROOF = "id, status, reaction, auto_validated, purged_at, created_at";
const STATUS: Record<string, string> = { validee: "Validée", refusee: "Refusée", en_attente: "En attente", retiree: "Retirée" };

export default async function Page() {
  const { supabase, me } = await requirePlayer();
  const [{ data: quests, error }, { data: versus, error: e2 }] = await Promise.all([
    supabase.from("proofs").select(`${PROOF}, quests(title)`).eq("user_id", me.id)
      .order("created_at", { ascending: false }).limit(20).returns<Row[]>(),
    supabase.from("challenge_proofs").select(`${PROOF}, challenges(exercises(name))`).eq("user_id", me.id)
      .order("created_at", { ascending: false }).limit(20).returns<VersusRow[]>(),
  ]);
  if (error || e2) throw new Error((error ?? e2)!.message);
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: me.timezone });
  const history = [
    ...quests!.map((p) => ({ ...p, versus: false, title: p.quests.title })),
    ...versus!.map((p) => ({ ...p, versus: true, title: `Versus : ${p.challenges.exercises.name}` })),
  ].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)).slice(0, 20);
  const [flames, { data: won }, { data: chests }, { data: seasons }, { data: season }] = await Promise.all([
    getFlames(), supabase.from("user_badges").select("badge").eq("user_id", me.id),
    supabase.from("chests").select("rewards(id, kind, name)").eq("user_id", me.id).order("opened_at").returns<{ rewards: Reward | null }[]>(),
    supabase.from("season_results").select("month, xp, active_days, place, players, regular").eq("user_id", me.id)
      .order("month", { ascending: false }).returns<SeasonResult[]>(),
    supabase.rpc("season_ranking"),
  ]);
  const rewards = chests?.flatMap((c) => c.rewards ?? []) ?? [];
  const flame = flames.get(me.id)!;
  return (
    <>
      <header className="flex items-center gap-5">
        <Avatar value={me.avatar} frame={me.frame} size={96} />
        <div className="min-w-0 flex-1"><h1 className="break-words text-4xl">{me.username}</h1>{me.title && <p className="font-bold text-laiton">{rewards.find((r) => r.id === me.title)?.name}</p>}<p className="text-cendre">{levelName(me.level)}</p><p>Record de flamme : {days(flame.best)}</p></div>
        <RankSigil xp={me.xp} size={64} />
      </header>
      <AvatarPicker value={me.avatar} />
      <div className="mt-6"><XpWick xp={me.xp} /></div>
      <section className="mt-8">
        <h2 className="text-2xl">Les rangs</h2>
        <ol className="mt-3 grid grid-cols-6 text-center">
          {RANKS.map((r) => (
            <li key={r.letter} className={me.xp >= r.xp ? "text-laiton" : "text-cendre"}>
              <span className="font-titre block text-4xl">{r.letter}</span><span className="text-base">{nf.format(r.xp)}</span>
            </li>
          ))}
        </ol>
      </section>
      <section className="mt-8">
        <h2 className="text-2xl">Badges, {won?.length ?? 0} sur {BADGES.length}</h2>
        <ul className="mt-4 grid grid-cols-3 gap-x-3 gap-y-5">
          {BADGES.map((b) => {
            const has = !!won?.some((w) => w.badge === b.id);
            return (
              <li key={b.id} className="grid content-start justify-items-center text-center">
                <BadgeMark badge={b} won={has} />
                <b className={`mt-1 leading-tight ${has ? "" : "text-cendre"}`}>{b.name}</b>
                <span className="text-base leading-tight text-cendre">{b.how}</span>
              </li>
            );
          })}
        </ul>
      </section>
      <SeasonHistory results={seasons ?? []} mine={(season as { user_id: string; xp: number; active_days: number }[] | null)?.find((s) => s.user_id === me.id)} />
      <section className="mt-8">
        <h2 className="text-2xl">Titres et cadres</h2>
        {rewards.length ? <RewardPicker rewards={rewards} title={me.title} frame={me.frame} />
          : <p className="mt-2 text-cendre">Cinq jours actifs dans la semaine ouvrent un coffre. Tu y gagneras un titre ou un cadre.</p>}
      </section>
      <section id="preuves" className="mt-8">
        <h2 className="text-2xl">Tes dernières preuves</h2>
        {history.length === 0 ? <p className="mt-2 text-cendre">Ta première vidéo apparaîtra ici.</p> : (
          <ul className="mt-2 divide-y divide-joint">
            {history.map((p) => (
              <li key={p.id} className="py-3">
                <div className="flex justify-between gap-4">
                <span className="min-w-0 break-words"><b>{p.title}</b><br /><span className="text-cendre">{longDate(day.format(new Date(p.created_at)))}</span></span>
                <span className="shrink-0 text-right">{STATUS[p.status]} {p.reaction}{p.auto_validated && <><br /><span className="text-cendre">sans réponse</span></>}</span>
                </div>
                {!p.purged_at && p.status !== "retiree" && <WithdrawProof id={p.id} versus={p.versus} waiting={p.status === "en_attente"} />}
              </li>
            ))}
          </ul>
        )}
      </section>
      <div className="mt-8 grid gap-3">
        <Link className="btn btn-pierre" href="/coach">Mon coach</Link>
        <Link className="btn btn-pierre" href="/guide">Guide des exercices</Link>
        <Link className="btn btn-pierre" href="/decouvrir">Comment marche RYZELFit</Link>
        <Link className="btn btn-pierre" href="/bienvenue?next=/profil">Modifier ma fiche</Link>
        <Link className="btn btn-pierre" href="/notifications">Notifications</Link>
        <Link className="btn btn-pierre" href="/installer">Installer l'application</Link>
        <Link className="btn btn-pierre" href="/confidentialite">Vie privée</Link>
        <SignOut />
      </div>
    </>
  );
}

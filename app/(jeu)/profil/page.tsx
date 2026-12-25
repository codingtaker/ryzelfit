import Link from "next/link";
import { BadgeMark } from "@/components/badges";
import { SignOut } from "@/components/push-actions";
import { RankSigil, XpWick } from "@/components/sigils";
import { BADGES, days, levelName, longDate, RANKS, nf } from "@/lib/game";
import { getFlames, requirePlayer } from "@/lib/player";

type Row = { id: string; status: string; reaction: string | null; auto_validated: boolean; quests: { title: string; quest_date: string } };
const STATUS: Record<string, string> = { validee: "Validée", refusee: "Refusée", en_attente: "En attente" };

export default async function Page() {
  const { supabase, me } = await requirePlayer();
  const { data: history, error } = await supabase.from("proofs")
    .select("id, status, reaction, auto_validated, quests(title, quest_date)").eq("user_id", me.id)
    .order("created_at", { ascending: false }).limit(20).returns<Row[]>();
  const [flames, { data: won }] = await Promise.all([getFlames(), supabase.from("user_badges").select("badge").eq("user_id", me.id)]);
  const flame = flames.get(me.id)!;
  if (error) throw new Error(error.message);
  return (
    <>
      <header className="flex items-center gap-5">
        <RankSigil xp={me.xp} size={96} />
        <div className="min-w-0"><h1 className="break-words text-4xl">{me.username}</h1><p className="text-cendre">{levelName(me.level)}</p><p>Record de flamme : {days(flame.best)}</p></div>
      </header>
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
      <section className="mt-8">
        <h2 className="text-2xl">Tes dernières preuves</h2>
        {history.length === 0 ? <p className="mt-2 text-cendre">Ta première vidéo apparaîtra ici.</p> : (
          <ul className="mt-2 divide-y divide-joint">
            {history.map((p) => (
              <li key={p.id} className="flex justify-between gap-4 py-3">
                <span><b>{p.quests.title}</b><br /><span className="text-cendre">{longDate(p.quests.quest_date)}</span></span>
                <span className="text-right">{STATUS[p.status]} {p.reaction}{p.auto_validated && <><br /><span className="text-cendre">sans réponse</span></>}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <div className="mt-8 grid gap-3">
        <Link className="btn btn-pierre" href="/coach">Mon coach</Link>
        <Link className="btn btn-pierre" href="/bienvenue?next=/profil">Modifier ma fiche</Link>
        <Link className="btn btn-pierre" href="/notifications">Notifications</Link>
        <SignOut />
      </div>
    </>
  );
}

import Link from "next/link";
import { ProofReview } from "@/components/proof-review";
import { VersusAnswer, VersusCancel } from "@/components/versus-actions";
import { VersusScore } from "@/components/versus-score";
import { days, endTime, UNITS, VERSUS_MODES, VERSUS_XP, type Versus } from "@/lib/game";
import { getFriends, openDay, refreshVersus, requirePlayer } from "@/lib/player";

type Proof = { id: string; challenge_id: string; user_id: string; path: string; reported: number; gesture: string };
const FIELDS = "*, exercises(name, unit, instruction), challenge_members(user_id, goal, total, percent)";

export default async function Page() {
  const { supabase, me } = await requirePlayer();
  await Promise.all([refreshVersus(), openDay()]);
  const [friends, { data: open, error }, { data: past, error: e2 }, { data: pending, error: e3 }] = await Promise.all([
    getFriends(),
    supabase.from("challenges").select(FIELDS).in("status", ["propose", "en_cours"]).order("created_at").returns<Versus[]>(),
    supabase.from("challenges").select(FIELDS).eq("status", "termine").order("ends_at", { ascending: false }).limit(5).returns<Versus[]>(),
    supabase.from("challenge_proofs").select("id, challenge_id, user_id, path, reported, gesture")
      .eq("status", "en_attente").order("created_at").returns<Proof[]>(),
  ]);
  const failed = error ?? e2 ?? e3;
  if (failed || !open || !past || !pending) throw new Error(failed?.message ?? "Arène illisible");

  const toJudge = pending.filter((p) => p.user_id !== me.id);
  const { data: urls } = toJudge.length
    ? await supabase.storage.from("preuves").createSignedUrls(toJudge.map((p) => p.path), 3600) : { data: [] };

  const nameOf = (id?: string) => friends.find((f) => f.id === id)?.username ?? "Un ancien allié";
  const rivalOf = (v: Versus) => v.challenge_members.find((m) => m.user_id !== me.id);
  const mine = (v: Versus) => v.challenge_members.find((m) => m.user_id === me.id)!;
  const running = open.filter((v) => v.status === "en_cours");
  const received = open.filter((v) => v.status === "propose" && v.created_by !== me.id);
  const sent = open.filter((v) => v.status === "propose" && v.created_by === me.id);
  const terms = (v: Versus) => `${days(v.days)}, mode ${VERSUS_MODES.find((m) => m.id === v.mode)!.name.toLowerCase()}`;
  const goals = (v: Versus) => v.mode === "equitable" && rivalOf(v) && (
    <p className="text-cendre">Objectifs : {mine(v).goal} {UNITS[v.exercises.unit]} pour toi, {rivalOf(v)!.goal} pour {nameOf(rivalOf(v)!.user_id)}.</p>
  );
  const stake = (v: Versus) => v.stake && <p className="break-words">Gage du perdant : <b>{v.stake}</b></p>;

  return (
    <>
      <h1 className="text-4xl">L'arène</h1>
      <p className="mt-2 text-cendre">Un exercice, un adversaire, un vainqueur. La victoire rapporte {VERSUS_XP} XP.</p>
      {friends.length
        ? <Link className="btn btn-braise mt-5 w-full" href="/arene/nouveau">Lancer un versus</Link>
        : <section className="mt-8 border-l-4 border-braise pl-4">
            <h2 className="text-2xl">Il te manque un adversaire</h2>
            <p className="my-2">Invite un ami pour pouvoir le défier.</p>
            <Link className="btn btn-braise mt-1" href="/allies">Inviter un ami</Link>
          </section>}

      {received.length > 0 && (
        <section className="mt-8 grid gap-3">
          <h2 className="text-2xl">Défis reçus</h2>
          {received.map((v) => (
            <article key={v.id} className="contrat grid gap-2 p-5">
              <h3 className="break-words text-2xl">{nameOf(v.created_by)} te défie : {v.exercises.name}</h3>
              <p>{terms(v)}. Le chrono part dès que tu acceptes.</p>
              {goals(v)}{stake(v)}
              <VersusAnswer id={v.id} />
            </article>
          ))}
        </section>
      )}

      {toJudge.length > 0 && (
        <section className="mt-8 grid gap-6">
          <h2 className="text-2xl">Preuves à juger</h2>
          {toJudge.map((p, i) => {
            const v = running.find((x) => x.id === p.challenge_id);
            return v && <ProofReview key={p.id} id={p.id} versus url={urls?.[i]?.signedUrl ?? null} title={v.exercises.name}
              unit={v.exercises.unit} reported={p.reported} gesture={p.gesture} name={nameOf(p.user_id)} />;
          })}
        </section>
      )}

      {running.length > 0 && (
        <section className="mt-8 grid gap-3">
          <h2 className="text-2xl">Versus en cours</h2>
          {running.map((v) => {
            const over = Date.parse(v.ends_at!) <= Date.now();
            const waiting = pending.filter((p) => p.challenge_id === v.id && p.user_id === me.id).length;
            return (
              <article key={v.id} className="contrat grid gap-3 p-5">
                <div>
                  <h3 className="break-words text-2xl">{v.exercises.name}</h3>
                  <p className="text-cendre">{over ? "Temps écoulé. Le résultat tombe quand toutes les preuves sont jugées." : `Fin ${endTime(v.ends_at!, me.timezone)}`}</p>
                </div>
                <VersusScore versus={v} me={me.id} rival={nameOf(rivalOf(v)?.user_id)} />
                {stake(v)}
                {waiting > 0 && <p className="text-cendre">{waiting > 1 ? `${waiting} vidéos attendent` : "Une vidéo attend"} le jugement de ton adversaire, 24 heures au maximum.</p>}
                {!over && rivalOf(v) && <Link className="btn btn-braise" href={`/filmer/versus/${v.id}`}>Me filmer</Link>}
              </article>
            );
          })}
        </section>
      )}

      {sent.length > 0 && (
        <section className="mt-8 grid gap-3">
          <h2 className="text-2xl">En attente de réponse</h2>
          {sent.map((v) => (
            <article key={v.id} className="contrat grid gap-2 p-5">
              <h3 className="break-words text-2xl">{v.exercises.name} contre {nameOf(rivalOf(v)?.user_id)}</h3>
              <p>{terms(v)}. Sans réponse sous 48 heures, le défi s'annule.</p>
              {goals(v)}{stake(v)}
              <VersusCancel id={v.id} />
            </article>
          ))}
        </section>
      )}

      {past.length > 0 && (
        <section className="mt-8 grid gap-3">
          <h2 className="text-2xl">Derniers résultats</h2>
          {past.map((v) => {
            const rival = nameOf(rivalOf(v)?.user_id);
            return (
              <article key={v.id} className="contrat grid gap-3 p-5">
                <div>
                  <h3 className={`break-words text-2xl ${v.winner_id === me.id ? "text-mousse" : ""}`}>
                    {v.winner_id === me.id ? `Victoire, +${VERSUS_XP} XP` : v.winner_id ? `${rival} l'emporte` : "Pas de vainqueur"}
                  </h3>
                  <p className="text-cendre">{v.exercises.name}, {terms(v)}</p>
                </div>
                <VersusScore versus={v} me={me.id} rival={rival} />
                {v.stake && v.winner_id && <p className="break-words">{v.winner_id === me.id ? `${rival} te doit` : "Tu dois"} : <b>{v.stake}</b></p>}
              </article>
            );
          })}
        </section>
      )}
    </>
  );
}

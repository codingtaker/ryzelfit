import Link from "next/link";
import { EventCard } from "@/components/event-card";
import { ProofReview } from "@/components/proof-review";
import { RaidDeadline, RaidScore } from "@/components/raid";
import { RaidOwner, VersusAnswer, VersusCancel } from "@/components/versus-actions";
import { VersusScore } from "@/components/versus-score";
import { days, endTime, FIRST_ALLY_XP, RAID_FIELDS, RAID_RULE, RAID_XP, UNITS, VERSUS_MODES, VERSUS_XP, type Raid, type Versus } from "@/lib/game";
import { hasGuide } from "@/lib/guide";
import { getEvents, getFriends, openDay, refreshRaids, refreshVersus, requirePlayer } from "@/lib/player";

type Proof = { id: string; challenge_id: string; user_id: string; path: string; reported: number; gesture: string };
const FIELDS = "*, exercises(name, unit, instruction), challenge_members(user_id, goal, total, percent)";

export default async function Page() {
  const { supabase, me } = await requirePlayer();
  await Promise.all([refreshVersus(), openDay()]);
  // Après les verdicts automatiques ci-dessus, qui peuvent achever un boss.
  await refreshRaids();
  const [friends, { data: open, error }, { data: past, error: e2 }, { data: pending, error: e3 }, { data: raids, error: e4 }] = await Promise.all([
    getFriends(),
    supabase.from("challenges").select(FIELDS).in("status", ["propose", "en_cours"]).order("created_at").returns<Versus[]>(),
    supabase.from("challenges").select(FIELDS).eq("status", "termine").order("ends_at", { ascending: false }).limit(5).returns<Versus[]>(),
    supabase.from("challenge_proofs").select("id, challenge_id, user_id, path, reported, gesture")
      .eq("status", "en_attente").order("created_at").returns<Proof[]>(),
    supabase.from("raids").select(RAID_FIELDS).neq("status", "annule").order("created_at", { ascending: false }).limit(10).returns<Raid[]>(),
  ]);
  const failed = error ?? e2 ?? e3 ?? e4;
  if (failed || !open || !past || !pending || !raids) throw new Error(failed?.message ?? "Arène illisible");

  const toJudge = pending.filter((p) => p.user_id !== me.id);
  const { data: urls } = toJudge.length
    ? await supabase.storage.from("preuves").createSignedUrls(toJudge.map((p) => p.path), 3600) : { data: [] };

  const events = await getEvents();
  const inTeam = (r: Raid, answer: string) => r.raid_members.some((m) => m.user_id === me.id && m.answer === answer);
  const calls = raids.filter((r) => r.status === "recrute" && inTeam(r, "invite"));
  const joined = raids.filter((r) => inTeam(r, "accepte"));
  const gathering = joined.find((r) => r.status === "recrute");
  const raid = joined.find((r) => r.status === "en_cours");
  const pastRaids = joined.filter((r) => r.status === "gagne" || r.status === "perdu").slice(0, 3);
  const chief = (r: Raid) => r.raid_members.find((m) => m.user_id === r.created_by)?.username ?? "Un ancien allié";
  const ANSWERS = { invite: "n'a pas répondu", accepte: "est prêt", refuse: "a refusé" };

  const nameOf = (id?: string | null) => friends.find((f) => f.id === id)?.username ?? "Un ancien allié";
  const rivalOf = (v: Versus) => v.challenge_members.find((m) => m.user_id !== me.id);
  const mine = (v: Versus) => v.challenge_members.find((m) => m.user_id === me.id)!;
  const running = open.filter((v) => v.status === "en_cours");
  const received = open.filter((v) => v.status === "propose" && v.created_by !== me.id);
  const sent = open.filter((v) => v.status === "propose" && v.created_by === me.id);
  const terms = (v: Versus) => `${days(v.days)}, mode ${VERSUS_MODES.find((m) => m.id === v.mode)!.name.toLowerCase()}`;
  const goals = (v: Versus) => v.mode === "equitable" && rivalOf(v) && (
    <p className="text-cendre">Objectifs : {mine(v).goal} {UNITS[v.exercises.unit]} pour toi, {rivalOf(v)!.goal} pour {nameOf(rivalOf(v)!.user_id)}.</p>
  );
  const how = (v: Versus) => hasGuide(v.exercise_id) && <p><Link className="lien inline-flex items-center" href={`/guide/${v.exercise_id}`}>Comment faire ?</Link></p>;
  const stake = (v: Versus) => v.stake && <p className="break-words">Gage du perdant : <b>{v.stake}</b></p>;

  return (
    <>
      <h1 className="text-4xl">L'arène</h1>
      <p className="mt-2 text-cendre">Seul contre un allié en versus, {VERSUS_XP} XP. Ensemble contre un boss en raid, {RAID_XP} XP chacun.</p>
      {friends.length
        ? <div className="mt-5 grid grid-cols-2 gap-3">
            <Link className={`btn btn-braise ${raid || gathering ? "col-span-2" : ""}`} href="/arene/nouveau">Lancer un versus</Link>
            {!raid && !gathering && <Link className="btn btn-pierre" href="/arene/raid">Lancer un raid</Link>}
          </div>
        : <section className="mt-8 border-l-4 border-braise pl-4">
            <h2 className="text-2xl">Il te manque un adversaire</h2>
            <p className="my-2">Les versus et les raids se jouent à deux ou plus. Invite un ami : vous gagnez {FIRST_ALLY_XP} XP chacun si c'est votre premier allié.</p>
            <Link className="btn btn-braise mt-1" href="/allies">Inviter un ami</Link>
          </section>}

      {(events.current ?? events.last) && <EventCard event={(events.current ?? events.last)!} over={!events.current} />}

      {calls.length > 0 && (
        <section className="mt-8 grid gap-3">
          <h2 className="text-2xl">Appels en raid</h2>
          {calls.map((r) => (
            <article key={r.id} className="contrat grid gap-2 p-5">
              <h3 className="break-words text-2xl">{chief(r)} t'appelle contre {r.raid_bosses.name.replace(/^Le /, "le ").replace(/^L'/, "l'")}</h3>
              <p className="break-words">{days(r.days)}, avec {r.raid_members.filter((m) => m.user_id !== me.id).map((m) => m.username).join(", ")}. {RAID_XP} XP chacun si le boss tombe à temps.</p>
              <p className="text-cendre">Tes quêtes et versus validés le frappent. {RAID_RULE}</p>
              <VersusAnswer id={r.id} raid />
            </article>
          ))}
        </section>
      )}

      {(raid || gathering) && (
        <section className="mt-8 grid gap-3">
          <h2 className="text-2xl">{raid ? "Raid en cours" : "Ton équipe se forme"}</h2>
          {raid && (
            <article className="contrat grid gap-3 p-5">
              <div><h3 className="text-2xl">{raid.raid_bosses.name}</h3><RaidDeadline raid={raid} timezone={me.timezone} /></div>
              <RaidScore raid={raid} me={me.id} />
              <p className="text-cendre">{RAID_RULE} Au plus {3 * raid.raid_members.find((m) => m.user_id === me.id)!.daily} points par jour pour toi.</p>
              <Link className="btn btn-braise" href="/">Voir mes quêtes</Link>
            </article>
          )}
          {gathering && (
            <article className="contrat grid gap-2 p-5">
              <h3 className="text-2xl">{gathering.raid_bosses.name}</h3>
              <p>{days(gathering.days)}. Départ quand tout le monde a répondu, ou après 48 heures.</p>
              <ul className="text-cendre">
                {gathering.raid_members.filter((m) => m.user_id !== me.id).map((m) => <li key={m.user_id} className="break-words">{m.username} {ANSWERS[m.answer]}</li>)}
              </ul>
              {gathering.created_by === me.id && <RaidOwner id={gathering.id} ready={gathering.raid_members.filter((m) => m.answer === "accepte").length > 1} />}
            </article>
          )}
        </section>
      )}

      {received.length > 0 && (
        <section className="mt-8 grid gap-3">
          <h2 className="text-2xl">Défis reçus</h2>
          {received.map((v) => (
            <article key={v.id} className="contrat grid gap-2 p-5">
              <h3 className="break-words text-2xl">{nameOf(v.created_by)} te défie : {v.exercises.name}</h3>
              <p>{terms(v)}. Le chrono part dès que tu acceptes.</p>
              {goals(v)}{stake(v)}{how(v)}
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
                {stake(v)}{how(v)}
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

      {pastRaids.length > 0 && (
        <section className="mt-8 grid gap-3">
          <h2 className="text-2xl">Derniers raids</h2>
          {pastRaids.map((r) => {
            const struck = r.raid_members.some((m) => m.user_id === me.id && m.damage > 0);
            return (
              <article key={r.id} className="contrat grid gap-3 p-5">
                <div>
                  <h3 className={`text-2xl ${r.status === "gagne" ? "text-mousse" : ""}`}>{r.status === "perdu" ? "Le boss a tenu" : struck ? `Boss vaincu, +${RAID_XP} XP` : "Boss vaincu sans toi"}</h3>
                  <p className="text-cendre">{r.raid_bosses.name}, {days(r.days)}</p>
                </div>
                <RaidScore raid={r} me={me.id} />
              </article>
            );
          })}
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

import type { Metadata } from "next";
import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { JoinEvent, LeaveEvent, RivalMenu, StartStep } from "@/components/event-actions";
import { Figure } from "@/components/figure";
import { topOf } from "@/lib/figure";
import { eventDate, goal, nf, soloXp, type GameEvent, type Unit } from "@/lib/game";
import { GUIDES, hasGuide } from "@/lib/guide";
import { getEvents, getFriends, requirePlayer } from "@/lib/player";

export const metadata: Metadata = { title: "Défi du mois" };

type Step = { position: number; exercise_id: string; sets: number; target: number; sessions: number; xp: number; exercises: { name: string; unit: Unit } };
type Progress = { step: number; done: number; unlocked: boolean };
type Row = { place: number; user_id: string; username: string; avatar: string; xp: number; unverified: number; step: number; players: number };

export default async function Page() {
  const { supabase, me } = await requirePlayer();
  const { current, last, next } = await getEvents();
  const event: GameEvent | undefined = current ?? last;
  if (!event) return <><h1 className="text-4xl">Défi du mois</h1><p className="mt-2">Le prochain défi arrive bientôt.</p></>;

  const [friends, { data: steps, error }, { data: member, error: e2 }, { data: progress, error: e3 }, { data: ranking, error: e4 }, { data: sessions, error: e5 }] = await Promise.all([
    getFriends(),
    supabase.from("event_steps").select("position, exercise_id, sets, target, sessions, xp, exercises(name, unit)").eq("event_id", event.id).order("position").returns<Step[]>(),
    supabase.from("event_members").select("event_id").eq("event_id", event.id).eq("user_id", me.id).maybeSingle(),
    supabase.rpc("event_progress", { p_event: event.id }).returns<Progress[]>(),
    supabase.rpc("event_ranking", { p_event: event.id }).returns<Row[]>(),
    supabase.from("quests").select("event_step, status, quest_date").eq("user_id", me.id).eq("event_id", event.id).order("quest_date", { ascending: false }).limit(3),
  ]);
  const failed = error ?? e2 ?? e3 ?? e4 ?? e5;
  if (failed) throw new Error(failed.message);
  const rows = (ranking ?? []) as Row[], done = (progress ?? []) as Progress[];
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: me.timezone }).format(new Date());
  const yesterday = new Date(Date.parse(today) - 864e5).toISOString().slice(0, 10);
  const planned = sessions?.find((s) => s.quest_date === today && s.status === "a_faire");
  // Un jour plein de repos entre deux séances, comme le vérifie la base.
  const recent = sessions?.find((s) => s.quest_date >= yesterday && s.status !== "a_faire");
  const resting = !planned && !!recent;
  const open = !!current && !!member;
  // L'étape conseillée : la plus haute déjà ouverte.
  const aim = done.findLast((p) => p.unlocked)?.step ?? 1;
  const mine = rows.find((r) => r.user_id === me.id);
  const ahead = mine && rows.filter((r) => r.xp > mine.xp).at(-1);

  return (
    <>
      <p className="font-bold text-laiton">{current ? `Défi du mois, jusqu'au ${eventDate(event.ends_at, true)}` : "Défi terminé"}</p>
      <h1 className="text-4xl">{event.title}</h1>
      <p className="mt-2 text-xl">{event.pitch}</p>
      <p className="mt-4 border-l-4 border-laiton pl-4">{event.caution}</p>
      {!current && next && <p className="mt-4">Prochain défi : <b>{next.title}</b>, le {eventDate(next.starts_at)}.</p>}

      {current && !member && (
        <section className="contrat mt-6 grid gap-3 p-5">
          <h2 className="text-2xl">Ouvert à tous, amis ou pas</h2>
          <p>En participant, ton pseudo, ton emblème et ton XP du défi s'affichent dans un classement que tous les joueurs voient. Tes vidéos restent entre tes alliés et toi.</p>
          <JoinEvent id={event.id} />
        </section>
      )}
      {open && (
        <p role="status" className="mt-6 border-l-4 border-braise pl-4">
          {planned ? <>Ta séance du jour t'attend. <Link className="lien" href="/#defi">Voir ma quête</Link></>
            : resting ? "Jour de repos pour tes poignets et tes tendons. La prochaine séance s'ouvre " + (recent.quest_date === today ? "après-demain." : "demain.")
            : friends.length ? "Choisis une étape, filme-toi, et un allié valide ta séance."
            : "Choisis une étape. Sans allié, chaque séance rapporte la moitié de l'XP et s'affiche comme non vérifiée."}
        </p>
      )}

      <section className="mt-8">
        <h2 className="text-2xl">Les étapes</h2>
        <ol className="mt-3 grid gap-3">
          {steps!.map((s) => {
            const p = done.find((d) => d.step === s.position), guide = hasGuide(s.exercise_id) ? GUIDES[s.exercise_id] : null;
            const pose = guide && { ...guide.steps.at(s.exercise_id === "pompes_planche" ? 0 : -1)!.pose, arrow: undefined };
            const finished = !!p && p.done >= s.sessions, locked = !!member && !p?.unlocked;
            return (
              <li key={s.position} className={`contrat grid gap-3 p-4 ${locked ? "opacity-70" : ""}`}>
                <div className="flex items-center gap-4">
                  {pose && <Figure pose={pose} top={Math.min(-140, topOf([pose]))} label="" className="w-24 shrink-0" />}
                  <div className="min-w-0">
                    <p className="text-cendre">Étape {s.position}{finished && <b className="text-mousse">, réussie</b>}</p>
                    <h3 className="break-words text-xl">{s.exercises.name}</h3>
                    <p>{goal({ sets: s.sets, target: s.target, unit: s.exercises.unit })} <b className="whitespace-nowrap text-laiton">+{friends.length ? s.xp : soloXp(s.xp)} XP</b></p>
                    {member && !locked && <p className="text-cendre">{Math.min(p!.done, s.sessions)} séance{Math.min(p!.done, s.sessions) > 1 ? "s" : ""} sur {s.sessions}</p>}
                    {locked && <p className="text-cendre">S'ouvre après l'étape {s.position - 1}</p>}
                  </div>
                </div>
                {guide && <Link className="lien justify-self-start" href={`/guide/${s.exercise_id}`}>Comment faire ?</Link>}
                {open && !locked && !planned && !resting && <StartStep event={event.id} step={s.position} main={s.position === aim} />}
              </li>
            );
          })}
        </ol>
      </section>

      <section className="mt-8">
        <h2 className="text-2xl">Classement</h2>
        {!rows.length && <p className="mt-2 text-cendre">Personne pour l'instant. La première place est libre.</p>}
        {mine && ahead && <p className="mt-2">Encore <b>{nf.format(ahead.xp - mine.xp + 1)} XP</b> pour passer devant {ahead.username}.</p>}
        <ol className="mt-3 divide-y divide-joint">
          {rows.map((r) => (
            <li key={r.user_id} className={`flex flex-wrap items-center gap-3 py-3 ${r.user_id === me.id ? "bg-dalle px-3" : ""}`}>
              <b className="w-8 shrink-0 font-titre text-2xl text-laiton">{r.place}</b>
              <Avatar value={r.avatar} size={40} />
              <div className="min-w-0 grow basis-0">
                <b className="block truncate">{r.user_id === me.id ? "Toi" : r.username}</b>
                <span className="text-cendre">{r.step ? `Étape ${r.step}` : "Pas encore de séance"}{r.unverified > 0 && `, ${nf.format(r.unverified)} XP non vérifiés`}</span>
              </div>
              <span className="whitespace-nowrap font-bold">{nf.format(r.xp)} XP</span>
              {r.user_id !== me.id && !friends.some((f) => f.id === r.user_id) && <RivalMenu id={r.user_id} name={r.username} />}
            </li>
          ))}
        </ol>
        {rows.length > 0 && <p className="mt-2 text-cendre">{nf.format(rows[0].players)} participant{rows[0].players > 1 ? "s" : ""}. « Non vérifié » : séance faite sans allié pour la valider.</p>}
      </section>
      {open && <LeaveEvent id={event.id} />}
      <p className="mt-6 text-cendre">Arrête-toi si tu as mal. En cas de blessure ou de doute, demande l'avis d'un médecin.</p>
    </>
  );
}

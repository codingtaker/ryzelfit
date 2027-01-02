import Link from "next/link";
import { QuestCard } from "@/components/quest-card";
import { Chest } from "@/components/motivation";
import { EventCard } from "@/components/event-card";
import { InstallCard } from "@/components/install";
import { SaveDay } from "@/components/outbox";
import { FirstSteps } from "@/components/first-steps";
import { FlameStatus } from "@/components/flame-status";
import { NewBadges } from "@/components/badges";
import { NewSeason } from "@/components/seasons";
import { RaidDeadline, RaidScore } from "@/components/raid";
import { RankSigil, XpWick } from "@/components/sigils";
import { goal, longDate, RAID_FIELDS, type Quest, type Raid, type SeasonResult } from "@/lib/game";
import { getEvents, getFlames, getFriends, getRequests, openDay, refreshRaids, refreshVersus, requirePlayer } from "@/lib/player";
import { pushConfigured } from "@/lib/push";

export default async function Page() {
  const { supabase, me } = await requirePlayer();
  const [day] = await Promise.all([openDay(), refreshVersus()]);
  await refreshRaids();
  await Promise.all([supabase.rpc("claim_badges"), supabase.rpc("claim_seasons")]);
  const yesterday = new Date(Date.parse(day.today) - 864e5).toISOString().slice(0, 10);
  const [friends, { data, error }, { data: fresh }, flames, { data: badges }, { count: devices }, { data: raids }, { data: nudges }, { data: chest }, { data: seasons }, { data: votes }, { count: played }] = await Promise.all([
    getFriends(),
    supabase.from("quests").select("*").eq("user_id", me.id).gte("quest_date", yesterday)
      .order("quest_date").order("position", { nullsFirst: false }).order("created_at").returns<Quest[]>(),
    // Relu après l'ouverture du jour : une validation automatique a pu ajouter de l'XP.
    supabase.from("profiles").select("xp").eq("id", me.id).single(),
    getFlames(),
    supabase.from("user_badges").select("badge").eq("user_id", me.id).is("seen_at", null),
    supabase.from("push_subscriptions").select("id", { count: "exact", head: true }).eq("user_id", me.id),
    supabase.from("raids").select(RAID_FIELDS).eq("status", "en_cours").returns<Raid[]>(),
    supabase.rpc("my_nudges").returns<string[]>(),
    supabase.rpc("chest_status").single<{ days: number; ready: boolean; opened: boolean }>(),
    supabase.from("season_results").select("month, xp, active_days, place, players, regular").eq("user_id", me.id)
      .is("seen_at", null).order("month", { ascending: false }).returns<SeasonResult[]>(),
    supabase.rpc("my_votes"),
    supabase.from("quests").select("id", { count: "exact", head: true }).eq("user_id", me.id).in("status", ["validee", "en_attente"]),
  ]);
  if (error) throw new Error(error.message);

  const { data: tries } = await supabase.from("proofs").select("quest_id").eq("user_id", me.id)
    .in("quest_id", data.filter((q) => q.status === "refusee" || q.status === "a_faire").map((q) => q.id));
  // Preuve refusée ou retirée : un second essai, jusqu'au lendemain.
  const canRetry = (q: Quest) => (q.status === "refusee" || q.status === "a_faire") && tries?.filter((t) => t.quest_id === q.id).length === 1;

  // Une quête surprise manquée disparaît, sans trace ni reproche.
  const missed = (q: Quest) => q.status === "a_faire" && !!q.expires_at && Date.parse(q.expires_at) < Date.now() && !canRetry(q);
  const today = data.filter((q) => q.quest_date === day.today && !missed(q));
  const late = data.filter((q) => q.quest_date === yesterday && canRetry(q));
  const soon = data.filter((q) => q.quest_date > day.today);
  const [requests, events] = await Promise.all([getRequests(), getEvents()]);
  const asking = requests.find((r) => !r.sent), asked = requests.find((r) => r.sent);
  const names = Object.fromEntries(friends.map((f) => [f.id, f.username!]));
  const programme = today.filter((q) => q.source === "programme");
  const surprise = today.filter((q) => q.source === "surprise");
  const back = today.filter((q) => q.source === "retour");
  const extra = today.filter((q) => q.source === "perso" || q.source === "ami");
  const trial = today.filter((q) => q.source === "evenement");
  const callers = nudges as string[] | null;
  // Un équipier qui a refusé voit encore le raid en base, mais il n'y joue pas.
  const raid = raids?.find((r) => r.raid_members.some((m) => m.user_id === me.id && m.answer === "accepte"));
  const xp = fresh?.xp ?? me.xp;
  const closing = new Intl.DateTimeFormat("fr-FR", { timeZone: me.timezone, hour: "2-digit", minute: "2-digit" });
  const planned = today.filter((q) => q.source !== "surprise");
  const done = planned.length > 0 && planned.every((q) => q.status === "validee" || q.status === "en_attente");

  const canFilm = (q: Quest) => friends.length > 0 && (q.status === "a_faire" || canRetry(q));
  // Sans allié, la quête du jour se déclare faite, pour la moitié de l'XP.
  const canSolo = (q: Quest) => !friends.length && q.status === "a_faire" && q.quest_date === day.today;
  const card = (q: Quest) => (
    <QuestCard key={q.id} quest={q} canFilm={canFilm(q)} canSolo={canSolo(q)} votes={(votes as { quest_id: string; judges: number; yes: number }[] | null)?.find((v) => v.quest_id === q.id)}
      note={q.source === "surprise" && q.status === "a_faire" ? `Double XP, jusqu'à ${closing.format(new Date(q.expires_at!))}` : q.source === "retour" && friends.length && q.status !== "validee" ? "30 XP de bonus" : undefined}
      from={q.source === "ami" ? names[q.created_by ?? ""] ?? "un ami" : undefined} />
  );

  return (
    <>
      <header className="flex items-center justify-between gap-4">
        <div>
          <p className="text-cendre first-letter:uppercase">{longDate(day.today)}</p>
          <h1 className="text-4xl">{programme.length ? "Tes quêtes du jour" : back.length ? "On reprend en douceur" : "Jour de repos"}</h1>
        </div>
        <RankSigil xp={xp} />
      </header>
      <div className="mt-5"><XpWick xp={xp} /></div>
      <FlameStatus flame={flames.get(me.id)!} rest={!programme.length} />
      {!!seasons?.length && <NewSeason results={seasons} />}
      {!!badges?.length && <NewBadges ids={badges.map((b) => b.badge)} />}

      <SaveDay day={{
        userId: me.id, date: day.today, timezone: me.timezone, gesture: day.gesture, friends: friends.map((f) => ({ id: f.id, name: f.username! })),
        quests: [...late, ...today].filter((q) => canFilm(q) && q.source !== "surprise").map((q) => ({ id: q.id, title: q.title, goal: goal(q), unit: q.unit, total: q.sets * q.target, instruction: q.instruction })),
      }} />

      {friends.length === 0 && !(asking || asked) && <FirstSteps played={!!played} />}
      {friends.length === 0 && (asking || asked) && (
        <section className="mt-8 border-l-4 border-braise pl-4">
          <h2 className="text-2xl">{asking ? `${asking.username} veut devenir ton allié` : `Demande envoyée à ${asked!.username}`}</h2>
          <p className="my-2">{asking ? "Accepte sa demande : vous validerez vos vidéos l'un de l'autre."
            : "Dès que vous serez alliés, il validera tes vidéos et tu gagneras toute l'XP."}</p>
          <Link className="btn btn-braise mt-1" href="/allies">{asking ? "Répondre à sa demande" : "Voir ma demande"}</Link>
        </section>
      )}

      {!!callers?.length && !flames.get(me.id)!.done_today && (
        <p role="status" className="mt-6 border-l-4 border-braise pl-4 text-xl"><b>{callers.join(", ")}</b> {callers.length > 1 ? "te donnent" : "te donne"} un coup de coude.</p>
      )}

      {surprise.length > 0 && (
        <section className="mt-8 grid gap-3">
          <h2 className="text-2xl">Quête surprise</h2>
          {surprise.map(card)}
        </section>
      )}

      {back.length > 0 && (
        <section className="mt-8 grid gap-3">
          <h2 className="text-2xl">Content de te revoir</h2>
          <p>Une seule série, toute légère, pour reprendre. Le reste peut attendre.</p>
          {back.map(card)}
        </section>
      )}

      {late.length > 0 && (
        <section className="mt-8 grid gap-3">
          <h2 className="text-2xl">À refaire aujourd'hui</h2>
          {late.map(card)}
        </section>
      )}

      {trial.length > 0
        ? <section id="defi" className="mt-8 grid scroll-mt-4 gap-3">
            <h2 className="text-2xl">Défi du mois</h2>
            {trial.map(card)}
            <p><Link className="lien" href="/evenement">Voir les étapes et le classement</Link></p>
          </section>
        : events.current && <EventCard event={events.current} />}

      <p className="mt-6"><Link className="lien" href="/coach">Voir ma semaine et mon coach</Link></p>
      {pushConfigured() && devices === 0 && <p><Link className="lien" href="/notifications">Me prévenir quand un allié m'attend</Link></p>}

      <section id="programme" className="mt-4 grid scroll-mt-4 gap-3" aria-label="Programme du jour">
        {done && <p className="text-xl text-mousse">Tu as tout fait pour aujourd'hui.</p>}
        {programme.length ? programme.map(card)
          : !back.length && <p>Ton corps récupère, et c'est prévu par le programme. Une quête te tente quand même ? <Link className="lien" href="/quetes/nouvelle">Crée la tienne</Link>.</p>}
      </section>

      {chest && <Chest {...chest} avatar={me.avatar} />}

      <InstallCard />

      {raid && (
        <section className="mt-8">
          <h2 className="text-2xl">Raid en cours</h2>
          <article className="contrat mt-3 grid gap-3 p-5">
            <div><h3 className="text-2xl">{raid.raid_bosses.name}</h3><RaidDeadline raid={raid} timezone={me.timezone} /></div>
            <RaidScore raid={raid} me={me.id} />
          </article>
        </section>
      )}

      {extra.length > 0 && (
        <section className="mt-8 grid gap-3"><h2 className="text-2xl">Quêtes entre amis et perso</h2>{extra.map(card)}</section>
      )}

      {soon.length > 0 && (
        <section className="mt-8"><h2 className="text-2xl">Bientôt</h2>
          <ul className="mt-2 divide-y divide-joint">
            {soon.slice(0, 5).map((q) => (
              <li key={q.id} className="flex justify-between gap-4 py-2"><span>{q.title}</span><span className="text-right text-cendre">{longDate(q.quest_date)}</span></li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

import Link from "next/link";
import { CoachSwitch, PainClear, WeekFeeling } from "@/components/coach-actions";
import { coachConfigured } from "@/lib/coach";
import { goal, levelName, longDate, type Program } from "@/lib/game";
import { openDay, requirePlayer } from "@/lib/player";

// L'appel à l'IA part de cette page : il peut durer 45 secondes.
export const maxDuration = 60;

export default async function Page() {
  const { supabase, me } = await requirePlayer();
  const day = await openDay();
  const [programs, fitness, pains, status] = await Promise.all([
    supabase.from("programs").select("id, starts_on, origin, message, feeling, program_items(day, position, exercise_id, sets, target, rest_seconds, exercises(name, unit))")
      .eq("user_id", me.id).lte("starts_on", day.today).order("starts_on", { ascending: false }).limit(2).returns<Program[]>(),
    supabase.from("fitness_profiles").select("coach_enabled").eq("user_id", me.id).single(),
    supabase.from("exercise_pains").select("exercise_id, exercises(name)").eq("user_id", me.id).order("created_at")
      .returns<{ exercise_id: string; exercises: { name: string } }[]>(),
    supabase.rpc("coach_status").single<{ sessions: number; call_status: string | null }>(),
  ]);
  for (const { error } of [programs, fitness, pains, status]) if (error) throw new Error(error.message);
  const [week, previous] = programs.data!;
  const enabled = fitness.data!.coach_enabled;
  const configured = coachConfigured();
  const canAsk = configured && status.data!.sessions > 0 && !status.data!.call_status;
  // Avant de préparer une semaine, le ressenti utile est celui de la précédente.
  const rated = canAsk && previous && !previous.feeling ? previous : week;
  const start = Date.parse(`${week.starts_on}T00:00:00Z`);

  return (
    <>
      <h1 className="text-4xl">Ta semaine</h1>
      <p className="mt-1 text-cendre">{week.origin === "ia" ? "Composée par le coach IA" : `Programme type, niveau ${levelName(me.level).toLowerCase()}`}</p>
      {week.message && <blockquote className="mt-4 border-l-4 border-laiton pl-4 text-xl">{week.message}</blockquote>}

      <ol className="mt-5 divide-y divide-joint">
        {Array.from({ length: 7 }, (_, i) => {
          const items = week.program_items.filter((x) => x.day === i + 1).sort((a, b) => a.position - b.position);
          const today = i + 1 === day.program_day;
          return (
            <li key={i} className="py-3" aria-current={today ? "date" : undefined}>
              <h2 className={`text-xl first-letter:uppercase ${today ? "text-laiton" : ""}`}>{longDate(new Date(start + i * 864e5).toISOString().slice(0, 10))}{today && ", aujourd'hui"}</h2>
              {items.length ? (
                <ul className="mt-1">
                  {items.map((x) => (
                    <li key={x.exercise_id} className="flex justify-between gap-4">
                      <span>{x.exercises.name}</span><span className="text-right text-cendre">{goal({ sets: x.sets, target: x.target, unit: x.exercises.unit })}</span>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-cendre">Repos</p>}
            </li>
          );
        })}
      </ol>

      <section className="mt-8">
        <h2 className="text-2xl">{rated === week ? "Ton ressenti cette semaine" : "Ton ressenti la semaine passée"}</h2>
        <p className="mt-1 text-cendre">Le coach IA dose la semaine suivante d'après ta réponse.</p>
        <WeekFeeling program={rated.id} value={rated.feeling} />
      </section>

      <section className="mt-8">
        <h2 className="text-2xl">Coach IA</h2>
        {!configured && !enabled ? <p className="mt-2 text-cendre">Il n'est pas encore disponible. Tu suis le programme de ton niveau.</p> : <>
          {enabled
            ? <p className="mt-2">Il est actif et prépare chaque nouvelle semaine si tu as joué dans les deux dernières.</p>
            : <div className="mt-2 grid gap-2">
                <p>Il compose ta semaine selon ta fiche, tes résultats et ton ressenti.</p>
                <p className="text-cendre">En l'activant, tu acceptes d'envoyer à Rodium AI ton niveau, ton objectif, ton matériel, tes jours, la gêne ou blessure écrite dans ta fiche et tes résultats de la semaine passée. Ton pseudo, ton e-mail et tes vidéos ne sont pas envoyés.</p>
              </div>}
          <CoachSwitch enabled={enabled} canAsk={canAsk} />
        </>}
      </section>

      <section id="douleurs" className="mt-8 scroll-mt-6">
        <h2 className="text-2xl">Exercices retirés</h2>
        {pains.data!.length === 0 ? <p className="mt-2 text-cendre">Aucun. Si un exercice te fait mal, signale-le sur sa quête du jour.</p> : <>
          <p className="mt-2 border-l-4 border-sang pl-3">En cas de douleur, arrête l'exercice et consulte un professionnel de santé avant de le reprendre.</p>
          <ul className="mt-2 divide-y divide-joint">
            {pains.data!.map((p) => (
              <li key={p.exercise_id} className="flex items-center justify-between gap-4 py-2"><span>{p.exercises.name}</span><PainClear exercise={p.exercise_id} name={p.exercises.name} /></li>
            ))}
          </ul>
        </>}
      </section>

      <Link className="btn btn-pierre mt-8 w-full" href="/bienvenue?next=/coach">Modifier ma fiche</Link>
    </>
  );
}

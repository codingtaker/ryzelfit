// Coach visuel : lit les 33 points du corps et juge squats, fentes, pompes et gainage. Aucun accès au réseau ni à l'écran.
// Les seuils viennent de mesures sur de vraies vidéos, de face et de profil. Le coach conseille ; l'allié décide.
export type Point = { x: number; y: number; z: number; visibility: number };
export type Move = "squat" | "fente" | "pompe" | "pompe_genoux" | "gainage";
/** `attente` : rien à juger encore. En gainage, `reps` et `good` sont des secondes. */
export type Verdict = { tone: "attente" | "bien" | "mal"; hint: string; reps: number; good: number };

/** Bip à jouer entre deux verdicts : une faute ne sonne qu'une fois, puis à chaque répétition manquée. `every` espace les bips du gainage. */
export function beepFor(before: Verdict | undefined, after: Verdict, every = 1): "bien" | "mal" | null {
  const passed = (key: "reps" | "good") => Math.floor(after[key] / every) > Math.floor((before?.[key] ?? 0) / every);
  const reps = passed("reps"), good = passed("good");
  if (after.tone === "mal" && (before?.tone !== "mal" || (reps && !good))) return "mal";
  return good ? "bien" : null;
}

const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
/** Seulement les gestes que le coach sait lire. Une quête inventée compte si son nom est sans ambiguïté. */
export function moveOf(exercise: string | null, title: string, unit: string): Move | null {
  const names: Record<string, Move> = {
    squats: "squat", squat: "squat", fentes: "fente", fente: "fente", pompes: "pompe", pompe: "pompe",
    pompes_genoux: "pompe_genoux", "pompes sur les genoux": "pompe_genoux", gainage: "gainage", planche: "gainage",
    squats_goblet: "squat", squats_elastique: "squat", "push up": "pompe", "push ups": "pompe", pushup: "pompe", pushups: "pompe", "pompes genoux": "pompe_genoux",
  };
  // « 20 pompes », « Faire des squats ! » : le nombre et les petits mots ne changent pas l'exercice.
  const short = plain(title).replace(/[^a-z]+/g, " ").replace(/\b(faire|fais|fait|des|les|de|x|serie|series|rep|reps|repetitions?)\b/g, " ").replace(/ +/g, " ").trim();
  const move = names[exercise ?? plain(title)] ?? (exercise ? null : names[short]) ?? null;
  return unit === (move === "gainage" ? "secondes" : "reps") ? move : null;
}

type Vec = [number, number, number];
const vec = (p: Point): Vec => [p.x, p.y, p.z];
const middle = (a: Point, b: Point): Vec => [(a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2];
const distance = (a: Vec, b: Vec) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
function angle(a: Vec, b: Vec, c: Vec) {
  const u = a.map((v, i) => v - b[i]), v = c.map((w, i) => w - b[i]);
  const cos = u.reduce((s, x, i) => s + x * v[i], 0) / (Math.hypot(...u) * Math.hypot(...v) || 1);
  return Math.acos(Math.max(-1, Math.min(1, cos))) * 180 / Math.PI;
}

// Côté gauche ; le droit suit d'un rang.
const [SHOULDER, ELBOW, WRIST, HIP, KNEE, ANKLE] = [11, 13, 15, 23, 25, 27];

/** Compte les allers-retours d'une articulation : pliée sous `down`, puis tendue au-delà de `up`. */
class Counter {
  reps = 0; good = 0;
  private low = 180; private since = 0; private bent = false; private last = 0;
  private down: number; private up: number; private deep: number;
  constructor(down: number, up: number, deep: number) { this.down = down; this.up = up; this.deep = deep; }
  /** Vrai ou faux quand une répétition se termine, selon sa profondeur et la posture (`sound`). */
  feed(value: number, time: number, sound = true): boolean | null {
    // Corps perdu trop longtemps : la répétition en cours ne veut plus rien dire.
    if (time - this.last > 1500) this.bent = false;
    this.last = time;
    if (!this.bent && value < this.down) { this.bent = true; this.low = value; this.since = time; }
    if (!this.bent) return null;
    this.low = Math.min(this.low, value);
    if (value < this.up) return null;
    this.bent = false;
    if (time - this.since < 400) return null;
    this.reps++;
    const deep = sound && this.low <= this.deep;
    if (deep) this.good++;
    return deep;
  }
  get bending() { return this.bent; }
}

type Flash = { tone: "bien" | "mal"; hint: string; until: number };

export class Coach {
  private legs = new Counter(130, 145, 110);
  private pushes = new Counter(125, 140, 100);
  /** Gainage : temps tenu, et temps bien tenu, en millisecondes. */
  private held = 0; private clean = 0;
  private pushedAt = -1e9; private pumpingUntil = -1e9;
  private stagger = 0;
  private smooth = new Map<string, number>();
  private fault = { hint: "", since: 0 };
  private flash: Flash | null = null;
  private seen = 0;
  private move: Move;
  constructor(move: Move) { this.move = move; }

  private soft(name: string, value: number) {
    const v = this.smooth.has(name) ? this.smooth.get(name)! * 0.4 + value * 0.6 : value;
    this.smooth.set(name, v);
    return v;
  }
  private say(tone: Verdict["tone"], hint: string): Verdict {
    if (this.move === "gainage") return { tone, hint, reps: Math.floor(this.held / 1000), good: Math.floor(this.clean / 1000) };
    const { reps, good } = this.move === "squat" || this.move === "fente" ? this.legs : this.pushes;
    return { tone, hint, reps, good };
  }
  /** Un tremblement ne vaut pas une faute : elle doit durer. */
  private lasting(fault: string, time: number) {
    if (fault !== this.fault.hint) this.fault = { hint: fault, since: time };
    return fault && time - this.fault.since >= 350 ? fault : "";
  }

  /** `points` : position dans l'image, de 0 à 1. `world` : position en mètres, y vers le bas. `ratio` : largeur sur hauteur. */
  read(points: Point[] | null, world: Point[] | null, time: number, ratio: number): Verdict {
    if (!points || !world) {
      if (time - this.seen > 600) this.smooth.clear();
      return this.say("attente", "Place-toi en entier dans l'image");
    }
    const move = this.move, standing = move === "squat" || move === "fente";
    const needed = standing ? [SHOULDER, HIP, KNEE, ANKLE] : move === "gainage" ? [SHOULDER, ELBOW, HIP, KNEE, ANKLE] : [SHOULDER, HIP, KNEE, ELBOW, WRIST];
    const sight = (side: number) => Math.min(...needed.map((i) => {
      const p = points[i + side];
      // Hors du cadre, le modèle devine : ce n'est plus une mesure.
      return p.x < -0.02 || p.x > 1.02 || p.y < -0.02 || p.y > 1.02 ? 0 : p.visibility;
    }));
    const left = sight(0), right = sight(1), side = right > left ? 1 : 0;
    if (Math.max(left, right) < 0.5) return this.say("attente", "Recule : on doit te voir en entier");
    const elapsed = Math.min(time - this.seen, 400);
    this.seen = time;

    const at = (i: number, s = side) => vec(world[i + s]);
    const bend = (s: number) => angle(at(HIP, s), at(KNEE, s), at(ANKLE, s));
    const shoulders = middle(world[SHOULDER], world[SHOULDER + 1]), hips = middle(world[HIP], world[HIP + 1]);
    const trunk = this.soft("tronc", angle(shoulders, hips, [hips[0], hips[1] - 1, hips[2]]));
    // En fente, les deux genoux plient ensemble : leur moyenne est plus sûre qu'un seul côté.
    const knee = this.soft("genou", move === "fente" && Math.min(left, right) >= 0.4 ? (bend(0) + bend(1)) / 2 : bend(side));
    const elbow = this.soft("coude", angle(at(SHOULDER), at(ELBOW), at(WRIST)));

    // Les gestes debout et au sol sont comptés chacun dans sa position : c'est ainsi que l'on repère une erreur d'exercice.
    // Un squat commencé debout reste un squat, même si le dos plonge.
    const upright = trunk < 55 || (standing && this.legs.bending && trunk < 85), lying = trunk > 48;
    if (!this.legs.bending) this.stagger = 0;
    // Un genou bien plus bas que l'autre, en longueurs de jambe : 0,5 à 0,65 en fente, 0,15 au plus en squat.
    if (knee < 125 && Math.min(points[KNEE].visibility, points[KNEE + 1].visibility) >= 0.4)
      this.stagger = Math.max(this.stagger, Math.abs(world[KNEE].y - world[KNEE + 1].y) / (distance(at(HIP), at(KNEE)) + distance(at(KNEE), at(ANKLE)) || 1));
    const split = this.stagger > 0.32;
    const stepped = upright ? this.legs.feed(knee, time, move === "fente" ? split : move !== "squat" || !split) : null;
    const pushed = lying ? this.pushes.feed(elbow, time) : null;

    if (pushed !== null) {
      // Se poser puis se relever entre deux séries ressemble à une pompe ; deux de suite, c'en sont.
      if (time - this.pushedAt < 6000) this.pumpingUntil = time + 4000;
      this.pushedAt = time;
    }
    if (move === "gainage") return this.hold(points, world, side, ratio, time, elapsed, trunk, knee);
    const [mine, other] = standing ? [this.legs, this.pushes] : [this.pushes, this.legs];
    if (!mine.reps && other.reps >= 2) return this.say("mal", standing ? `On dirait des pompes, pas des ${move}s` : "On dirait des squats, pas des pompes");
    if (!standing && trunk < 40) return this.say("attente", "Mets-toi en position de pompe");
    if (standing && (trunk > 70 || (trunk > 55 && !this.legs.bending))) return this.say("attente", "Mets-toi debout");

    const done = standing ? stepped : pushed;
    if (done !== null) {
      const stance = move === "fente" && !split ? "Fais un grand pas en avant" : move === "squat" && split ? "Garde les pieds côte à côte" : "";
      this.flash = done ? { tone: "bien", hint: "Bien !", until: time + 900 } : { tone: "mal", hint: stance || "Descends plus bas", until: time + 1800 };
    }
    const fault = this.lasting(standing ? (trunk > (move === "fente" ? 45 : 55) && this.legs.bending ? "Redresse le dos" : "") : this.line(points, world, side, ratio), time);
    if (fault) return this.say("mal", fault);
    if (this.flash && time < this.flash.until) return this.say(this.flash.tone, this.flash.hint);
    return this.say("bien", mine.bending ? "Remonte" : move === "squat" ? "Descends" : move === "fente" ? "Un grand pas, puis descends" : "Descends, coudes près du corps");
  }

  /** Gainage : le temps ne court qu'en position, et n'est bon que si le corps est aligné. */
  private hold(points: Point[], world: Point[], side: number, ratio: number, time: number, elapsed: number, trunk: number, knee: number) {
    const s = vec(world[SHOULDER + side]), e = vec(world[ELBOW + side]);
    // À plat ventre, le corps est droit aussi : le bras doit porter, donc pointer vers le sol.
    const arm = this.soft("bras", angle(e, s, [s[0], s[1] + 1, s[2]]));
    if (trunk < 55 || arm > 50) { this.lasting("", time); return this.say("attente", "Mets-toi en gainage"); }
    if (time < this.pumpingUntil) return this.say("mal", "On dirait des pompes, pas du gainage");
    const fault = this.lasting(knee < 140 ? "Tends les jambes" : this.line(points, world, side, ratio), time);
    this.held += elapsed;
    if (!fault) this.clean += elapsed;
    return fault ? this.say("mal", fault) : this.say("bien", "Tiens bon");
  }

  /** Alignement épaules, hanches, chevilles (ou genoux). */
  private line(points: Point[], world: Point[], side: number, ratio: number) {
    const foot = (this.move === "pompe_genoux" ? KNEE : ANKLE) + side;
    if (points[foot].visibility < 0.5) return "";
    if (this.soft("ligne", angle(vec(world[SHOULDER + side]), vec(world[HIP + side]), vec(world[foot]))) >= 150) return "";
    const [s, h, f] = [points[SHOULDER + side], points[HIP + side], points[foot]];
    const reach = (f.x - s.x) * ratio;
    // Presque de face, on ne distingue plus un bassin haut d'un bassin bas.
    if (Math.abs(reach) < 0.15) return "";
    const expected = s.y + (f.y - s.y) * ((h.x - s.x) / (f.x - s.x));
    return h.y > expected ? "Ton bassin s'affaisse, serre le ventre" : "Baisse les fesses";
  }
}

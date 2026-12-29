// Coach visuel : lit les 33 points du corps et juge un squat ou une pompe. Aucun accès au réseau ni à l'écran.
// Les seuils viennent de mesures sur de vraies vidéos, de face et de profil. Le coach conseille ; l'allié décide.
export type Point = { x: number; y: number; z: number; visibility: number };
export type Move = "squat" | "pompe" | "pompe_genoux";
/** `attente` : rien à juger encore. */
export type Verdict = { tone: "attente" | "bien" | "mal"; hint: string; reps: number; good: number };

/** Bip à jouer entre deux verdicts : une faute ne sonne qu'une fois, puis à chaque répétition manquée. */
export function beepFor(before: Verdict | undefined, after: Verdict): "bien" | "mal" | null {
  const reps = after.reps > (before?.reps ?? 0), good = after.good > (before?.good ?? 0);
  if (after.tone === "mal" && (before?.tone !== "mal" || (reps && !good))) return "mal";
  return good ? "bien" : null;
}

const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
/** Seulement les gestes que le coach sait lire. Une quête inventée compte si son nom est sans ambiguïté. */
export function moveOf(exercise: string | null, title: string): Move | null {
  const key = exercise ?? { squats: "squats", squat: "squats", pompes: "pompes", pompe: "pompes", "pompes sur les genoux": "pompes_genoux" }[plain(title)];
  return key === "squats" ? "squat" : key === "pompes" ? "pompe" : key === "pompes_genoux" ? "pompe_genoux" : null;
}

type Vec = [number, number, number];
const vec = (p: Point): Vec => [p.x, p.y, p.z];
const middle = (a: Point, b: Point): Vec => [(a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2];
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
  /** Vrai ou faux quand une répétition se termine, selon sa profondeur. */
  feed(value: number, time: number): boolean | null {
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
    const deep = this.low <= this.deep;
    if (deep) this.good++;
    return deep;
  }
  get bending() { return this.bent; }
}

export class Coach {
  private squats = new Counter(130, 145, 110);
  private pushes = new Counter(125, 140, 100);
  private smooth = new Map<string, number>();
  private fault = { hint: "", since: 0 };
  private flash: { tone: "bien" | "mal"; hint: string; until: number } | null = null;
  private seen = 0;
  private move: Move;
  constructor(move: Move) { this.move = move; }

  private soft(name: string, value: number) {
    const v = this.smooth.has(name) ? this.smooth.get(name)! * 0.4 + value * 0.6 : value;
    this.smooth.set(name, v);
    return v;
  }
  private say(tone: Verdict["tone"], hint: string): Verdict {
    const { reps, good } = this.move === "squat" ? this.squats : this.pushes;
    return { tone, hint, reps, good };
  }

  /** `points` : position dans l'image, de 0 à 1. `world` : position en mètres, y vers le bas. `ratio` : largeur sur hauteur. */
  read(points: Point[] | null, world: Point[] | null, time: number, ratio: number): Verdict {
    if (!points || !world) {
      if (time - this.seen > 600) this.smooth.clear();
      return this.say("attente", "Place-toi en entier dans l'image");
    }
    const squat = this.move === "squat";
    const sight = (side: number) => [SHOULDER, HIP, KNEE, ...(squat ? [ANKLE] : [ELBOW, WRIST])].map((i) => {
      const p = points[i + side];
      // Hors du cadre, le modèle devine : ce n'est plus une mesure.
      return p.x < -0.02 || p.x > 1.02 || p.y < -0.02 || p.y > 1.02 ? 0 : p.visibility;
    });
    const [left, right] = [sight(0), sight(1)].map((v) => Math.min(...v));
    const side = right > left ? 1 : 0;
    if (Math.max(left, right) < 0.5) return this.say("attente", "Recule : on doit te voir en entier");
    this.seen = time;

    const at = (i: number) => vec(world[i + side]);
    const shoulders = middle(world[SHOULDER], world[SHOULDER + 1]), hips = middle(world[HIP], world[HIP + 1]);
    const trunk = this.soft("tronc", angle(shoulders, hips, [hips[0], hips[1] - 1, hips[2]]));
    const knee = this.soft("genou", angle(at(HIP), at(KNEE), at(ANKLE)));
    const elbow = this.soft("coude", angle(at(SHOULDER), at(ELBOW), at(WRIST)));
    // Les deux gestes sont comptés, chacun dans sa position : c'est ainsi que l'on repère une erreur d'exercice.
    // Un squat commencé debout reste un squat, même si le dos plonge.
    const upright = trunk < 55 || (squat && this.squats.bending && trunk < 85), lying = trunk > 48;
    const squatted = upright ? this.squats.feed(knee, time) : null;
    const pushed = lying ? this.pushes.feed(elbow, time) : null;
    const [mine, other] = squat ? [this.squats, this.pushes] : [this.pushes, this.squats];
    if (!mine.reps && other.reps >= 2) return this.say("mal", squat ? "On dirait des pompes, pas des squats" : "On dirait des squats, pas des pompes");
    if (!squat && trunk < 40) return this.say("attente", "Mets-toi en position de pompe");
    if (squat && (trunk > 70 || (trunk > 55 && !this.squats.bending))) return this.say("attente", "Mets-toi debout");

    const done = squat ? squatted : pushed;
    if (done !== null) this.flash = done ? { tone: "bien", hint: "Bien !", until: time + 900 } : { tone: "mal", hint: "Descends plus bas", until: time + 1800 };

    const fault = squat ? (trunk > 55 && this.squats.bending ? "Redresse le dos" : "") : this.line(points, world, side, ratio);
    if (fault !== this.fault.hint) this.fault = { hint: fault, since: time };
    // Un tremblement ne vaut pas une faute.
    if (fault && time - this.fault.since >= 350) return this.say("mal", fault);
    if (this.flash && time < this.flash.until) return this.say(this.flash.tone, this.flash.hint);
    return this.say("bien", mine.bending ? "Remonte" : squat ? "Descends" : "Descends, coudes près du corps");
  }

  /** Alignement épaules, hanches, chevilles (ou genoux). */
  private line(points: Point[], world: Point[], side: number, ratio: number) {
    const foot = (this.move === "pompe" ? ANKLE : KNEE) + side;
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

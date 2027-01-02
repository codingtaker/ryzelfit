import { elbow, skeleton, STEP, type Pose, type Pt } from "@/lib/figure";

const ARROWS = { haut: "M0 14V-14M-7 -7L0 -14L7 -7", bas: "M0 -14V14M-7 7L0 14L7 7", avant: "M-14 0H14M7 -7L14 0L7 7", arriere: "M14 0H-14M-7 -7L-14 0L-7 7" };
const NEAR = { skin: "#c98a5b", cloth: "#47626d", shoe: "var(--color-os)" }, FAR = { skin: "#875a3b", cloth: "#2f444c", shoe: "#8d9a9b" };

/** Un morceau de corps : deux bouts ronds de largeurs différentes. */
function limb([ax, ay]: Pt, [bx, by]: Pt, ra: number, rb: number) {
  const d = Math.hypot(bx - ax, by - ay) || 1, nx = -(by - ay) / d, ny = (bx - ax) / d;
  const at = (x: number, y: number) => `${x.toFixed(1)} ${y.toFixed(1)}`;
  return `M${at(ax + nx * ra, ay + ny * ra)}L${at(bx + nx * rb, by + ny * rb)}A${rb} ${rb} 0 0 0 ${at(bx - nx * rb, by - ny * rb)}L${at(ax - nx * ra, ay - ny * ra)}A${ra} ${ra} 0 0 0 ${at(ax + nx * ra, ay + ny * ra)}Z`;
}
const mix = ([ax, ay]: Pt, [bx, by]: Pt, t: number): Pt => [ax + (bx - ax) * t, ay + (by - ay) * t];

function Leg({ p: [hip, knee, ankle, toe], tone }: { p: Pt[]; tone: typeof NEAR }) {
  return <>
    <path d={limb(knee, ankle, 5.6, 3.6)} fill={tone.skin} /><path d={limb(hip, knee, 8, 5.8)} fill={tone.skin} />
    <path d={limb(hip, mix(hip, knee, 0.62), 8.8, 7.6)} fill={tone.cloth} /><path d={limb(ankle, toe, 4.6, 3.4)} fill={tone.shoe} />
  </>;
}
function Arm({ p: [shoulder, bend, hand], tone }: { p: Pt[]; tone: typeof NEAR }) {
  return <>
    <path d={limb(bend, hand, 4.4, 3.2)} fill={tone.skin} /><path d={limb(shoulder, bend, 6.4, 4.4)} fill={tone.skin} />
    <circle cx={hand[0]} cy={hand[1]} r="4.4" fill={tone.skin} />
  </>;
}
/** Le casque du logo, tourné vers la droite quand la tête est droite. */
const Helmet = ({ at: [x, y], turn }: { at: Pt; turn: number }) => (
  <g transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${turn})`}>
    <path d="M9 -11C2 -19 -12 -17 -15.500 -3L-15 9L-9 5C-10 -5 -5 -11 4 -12Z" fill="var(--color-braise)" />
    <path d="M-10 9C-12 -4 -7 -12 1 -12C8 -12 11 -6 11 -1L4 -1L4 3L10.500 4L8 12L3 12L1 7L-4 11Z" fill="var(--color-os)" />
  </g>
);

function Front({ front: { x, y, hands } }: { front: NonNullable<Pose["front"]> }) {
  const arm = (side: 1 | -1): Pt[] => { const s: Pt = [x + side * 17, y], h: Pt = [side * hands, -3]; return [s, elbow(s, h, side), h]; };
  const leg = (side: number) => <path d={limb([x * 0.8 + side * 6, y + 14], [side * 9, -5], 6, 3.4)} fill={FAR.cloth} />;
  return <>
    {leg(1)}{leg(-1)}
    <path d={limb([x - 12, y + 1], [x + 12, y + 1], 9, 9)} fill="var(--color-braise)" />
    <path d={limb([x, y + 3], [x * 0.9, y + 13], 14, 8)} fill="var(--color-braise)" />
    <Arm p={arm(-1)} tone={NEAR} /><Arm p={arm(1)} tone={NEAR} />
    <g transform={`translate(${x} ${y - 13})`}>
      <path d="M-4 -10C-4 -20 4 -20 4 -10Z" fill="var(--color-braise)" />
      <path d="M-11 2C-12 -8 -7 -13 0 -13C7 -13 12 -8 11 2L8 12L3 9V1H8V-3H-8V1H-3V9L-8 12Z" fill="var(--color-os)" />
    </g>
  </>;
}

/** Une position de l'exercice, dessinée à partir de ses angles. */
export function Figure({ pose, label, top = -172, className = "" }: { pose: Pose; label: string; top?: number; className?: string }) {
  const s = skeleton(pose);
  const hand = s.arm.at(-1)!, hand2 = s.arm2.at(-1)!, toe = s.leg.at(-1)!, ankle = s.leg[2];
  const bell = ([x, y]: Pt) => <path d={`M${x - 9} ${y}H${x + 9}M${x - 10} ${y - 6}V${y + 6}M${x + 10} ${y - 6}V${y + 6}`} strokeWidth="5" />;
  return (
    <svg viewBox={`-104 ${top} 208 ${12 - top}`} role="img" aria-label={label} className={className} fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d="M-98 5H98" stroke="var(--color-joint)" strokeWidth="3" />
      <g stroke="var(--color-laiton)">
        {pose.prop === "marche" && <path d={`M${toe[0] - 26} ${3 - STEP + 2}H${toe[0] + 8}V3H${toe[0] - 26}Z`} strokeWidth="3" fill="var(--color-dalle)" />}
        {pose.prop === "banc" && <path d={`M${hand[0] - 8} ${hand[1] + 7}H98M${hand[0] - 2} ${hand[1] + 7}V3M93 ${hand[1] + 7}V3`} strokeWidth="5" />}
        {pose.prop === "chaise" && <path d={`M${hand[0] - 36} -33H${hand[0] + 5}M${hand[0] - 32} -33V3M${hand[0] + 1} -33V3`} strokeWidth="5" />}
        {pose.prop === "siege" && <path d={`M${ankle[0] - 66} -27H${ankle[0] - 26}M${ankle[0] - 62} -27V3M${ankle[0] - 30} -27V3M${ankle[0] - 66} -27V-70`} strokeWidth="5" />}
        {pose.prop === "velo" && <g strokeWidth="4">
          <path d={`M${s.hip[0] - 14} ${s.hip[1] + 9}H${s.hip[0] + 14}M${s.hip[0]} ${s.hip[1] + 9}L${s.hip[0] + 8} 3M${hand[0]} ${hand[1]}L${hand[0] + 2} 3M${s.hip[0] - 14} 3H${hand[0] + 16}`} />
          <circle cx={(s.hip[0] + hand[0]) / 2 + 2} cy="-20" r="14" />
        </g>}
        {pose.prop === "rameur" && <g strokeWidth="4">
          <path d={`M-94 -8H86M${s.hip[0] - 12} ${s.hip[1] + 9}H${s.hip[0] + 12}M-90 -8V3M80 -8V3`} />
          <path d={`M${ankle[0] - 2} -8L${ankle[0] + 14} -34`} /><path d={`M${hand[0]} ${hand[1]}L84 -30`} strokeWidth="2" />
        </g>}
        {pose.prop === "elastique-mur" && <><path d="M90 3V-120" strokeWidth="5" /><path d={`M${hand[0]} ${hand[1]}L90 -84`} strokeWidth="3" strokeDasharray="1 6" /></>}
        {pose.prop === "elastique-pieds" && <path d={`M${hand[0]} ${hand[1]}L${toe[0] - 6} ${toe[1]}`} strokeWidth="3" strokeDasharray="1 6" />}
      </g>
      <g stroke="var(--color-nuit)" strokeWidth="1.2">
        {pose.front ? <Front front={pose.front} /> : <>
          <Arm p={s.arm2} tone={FAR} /><Leg p={s.leg2} tone={FAR} />
          {pose.prop === "halteres" && <g stroke="var(--color-laiton)" opacity=".7">{bell(hand2)}</g>}
          <path d={limb(s.shoulder, mix(s.shoulder, s.head, 0.7), 5.5, 4.5)} fill={NEAR.skin} />
          <Helmet at={s.head} turn={(pose.head ?? pose.torso) + 90} />
          <path d={limb(s.hip, s.shoulder, 8.5, 11)} fill="var(--color-braise)" />
          <Leg p={s.leg} tone={NEAR} />
          {pose.prop === "sac" && <g fill="var(--color-laiton)"><path d={`M${hand[0] - 5} ${hand[1] + 7}V${hand[1]}H${hand[0] + 5}V${hand[1] + 7}`} fill="none" stroke="var(--color-laiton)" strokeWidth="3" />
            <rect x={hand[0] - 12} y={hand[1] + 6} width="24" height="30" rx="7" /><rect x={hand[0] - 7} y={hand[1] + 19} width="14" height="11" rx="3" fill="var(--color-nuit)" opacity=".45" /></g>}
          <Arm p={s.arm} tone={NEAR} />
        </>}
      </g>
      {pose.prop === "halteres" && <g stroke="var(--color-laiton)">{bell(hand)}</g>}
      {pose.prop === "barre" && <path d={`M${hand[0] - 32} ${hand[1]}H${hand[0] + 32}`} stroke="var(--color-laiton)" strokeWidth="6" />}
      {pose.prop === "goblet" && <path d={`M${hand[0] + 2} ${hand[1] - 9}V${hand[1] + 11}M${hand[0] - 5} ${hand[1] - 9}H${hand[0] + 9}M${hand[0] - 5} ${hand[1] + 11}H${hand[0] + 9}`} stroke="var(--color-laiton)" strokeWidth="6" />}
      {pose.arrow && <g transform={`translate(-84 -84)`}><path d={ARROWS[pose.arrow]} stroke="var(--color-laiton)" strokeWidth="4" /></g>}
    </svg>
  );
}

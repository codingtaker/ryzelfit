import { skeleton, STEP, type Pose, type Pt } from "@/lib/figure";

const path = (points: Pt[]) => points.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");
const ARROWS = { haut: "M0 14V-14M-7 -7L0 -14L7 -7", bas: "M0 -14V14M-7 7L0 14L7 7", avant: "M-14 0H14M7 -7L14 0L7 7", arriere: "M14 0H-14M-7 -7L-14 0L-7 7" };

/** Une position de l'exercice, dessinée à partir de ses angles. */
export function Figure({ pose, label, top = -172, className = "" }: { pose: Pose; label: string; top?: number; className?: string }) {
  const s = skeleton(pose);
  const hand = s.arm.at(-1)!, hand2 = s.arm2.at(-1)!, toe = s.leg.at(-1)!, ankle = s.leg[2];
  const bell = ([x, y]: Pt) => <path d={`M${x - 9} ${y}H${x + 9}M${x - 10} ${y - 6}V${y + 6}M${x + 10} ${y - 6}V${y + 6}`} strokeWidth="5" />;
  return (
    <svg viewBox={`-100 ${top} 200 ${12 - top}`} role="img" aria-label={label} className={className} fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d="M-94 5H94" stroke="var(--color-joint)" strokeWidth="3" />
      <g stroke="var(--color-laiton)">
        {pose.prop === "marche" && <path d={`M${toe[0] - 26} ${3 - STEP + 2}H${toe[0] + 8}V3H${toe[0] - 26}Z`} strokeWidth="3" fill="var(--color-dalle)" />}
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
      <g stroke="#6d868e" strokeWidth="11"><path d={path(s.arm2)} strokeWidth="9" /><path d={path(s.leg2)} /></g>
      {pose.prop === "halteres" && <g stroke="var(--color-laiton)" opacity=".7">{bell(hand2)}</g>}
      <g stroke="var(--color-braise)" strokeWidth="19"><path d={path([s.hip, s.shoulder])} /></g>
      <g stroke="var(--color-os)" strokeWidth="11"><path d={path(s.leg)} /><path d={path(s.arm)} strokeWidth="9" stroke="var(--color-dalle)" /><path d={path(s.arm)} strokeWidth="8" /></g>
      <circle cx={s.head[0]} cy={s.head[1]} r="11.5" fill="var(--color-os)" />
      {pose.prop === "halteres" && <g stroke="var(--color-laiton)">{bell(hand)}</g>}
      {pose.prop === "goblet" && <path d={`M${hand[0] + 2} ${hand[1] - 9}V${hand[1] + 11}M${hand[0] - 5} ${hand[1] - 9}H${hand[0] + 9}M${hand[0] - 5} ${hand[1] + 11}H${hand[0] + 9}`} stroke="var(--color-laiton)" strokeWidth="6" />}
      {pose.arrow && <g transform={`translate(-80 -84)`}><path d={ARROWS[pose.arrow]} stroke="var(--color-laiton)" strokeWidth="4" /></g>}
    </svg>
  );
}

import { AVATAR_COLORS } from "@/lib/game";

const MARKS: Record<string, string> = {
  flamme: "M33 12c1 8 11 13 11 24a12 12 0 0 1-24 0c0-5 3-8 5-11 1 4 3 5 4 5 2-6-1-11 4-18z",
  epee: "M32 9l4 6v22h-8V15zM21 39h22v4H21zM30 45h4v9h-4z",
  bouclier: "M32 12l16 5v13c0 10-7 17-16 22-9-5-16-12-16-22V17z",
  marteau: "M17 14h30v13H17zM29 29h6v24h-6z",
  montagne: "M9 48l15-27 8 13 5-8 18 22z",
  eclair: "M37 10L18 35h11l-3 19 20-27H34z",
  etoile: "M32 11l6 13 15 2-11 10 3 15-13-7-13 7 3-15-11-10 15-2z",
  lune: "M38 12a20 20 0 1 0 14 28A17 17 0 0 1 38 12z",
};

export function Avatar({ value, size = 48, label }: { value: string; size?: number; label?: string }) {
  const [mark, color] = value.split("-");
  const tint = AVATAR_COLORS.find((c) => c.id === color)?.value ?? AVATAR_COLORS[0].value;
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} className="shrink-0" role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <circle cx="32" cy="32" r="30.5" fill="var(--color-dalle)" stroke={tint} strokeWidth="3" />
      <path d={MARKS[mark] ?? MARKS.flamme} fill={tint} />
    </svg>
  );
}

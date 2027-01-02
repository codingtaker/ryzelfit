import { Logo } from "./logo";

/** Le casque au centre, entouré d'ondes quand l'application cherche le réseau. */
export function Beacon({ searching }: { searching?: boolean }) {
  return (
    <div className="relative grid size-56 place-items-center" aria-hidden>
      <svg viewBox="0 0 224 224" className="absolute inset-0" fill="none" stroke="var(--color-joint)" strokeWidth="1.5">
        <circle cx="112" cy="112" r="72" fill="var(--color-dalle)" />
        {searching && [0, 1.2, 2.4].map((delay) => <circle key={delay} className="onde" cx="112" cy="112" r="110" strokeWidth="2" style={{ animationDelay: `${delay}s` }} />)}
      </svg>
      <span className="relative"><Logo height={104} /></span>
    </div>
  );
}

import { DIFFICULTY } from "../lib/format";
import type { Difficulty } from "../lib/types";

/** The brand's peak mark, reused as a difficulty meter: one filled peak per level. */
const PEAK = "M265.36,200.2a9.64,9.64,0,0,1-11.72,13.85,256.57,256.57,0,0,0-88.3-15.56q-8.7,0-17.28.57a255.61,255.61,0,0,0-120.29,39.3A7.66,7.66,0,0,1,17,228.06L87.4,106.17a4.06,4.06,0,0,1,7,0L112.21,137a5.53,5.53,0,0,0,9.58,0L167,58.73a9.65,9.65,0,0,1,16.71,0Z";

export function PeakMark({ size = 22, className = "" }: { size?: number; className?: string }) {
  return (
    <svg viewBox="15.94 53.91 250.74 185.7" width={size} height={(size * 185.7) / 250.74} className={className} aria-hidden="true">
      <path d={PEAK} fill="currentColor" />
    </svg>
  );
}

export function DifficultyMark({ level, showLabel = true }: { level: Difficulty; showLabel?: boolean }) {
  const info = DIFFICULTY[level];
  return (
    <span className={`difficulty difficulty-${level}`} title={info.note}>
      <span className="difficulty-peaks" aria-hidden="true">
        {[1, 2, 3, 4].map((n) => (
          <PeakMark key={n} size={14} className={n <= info.level ? "on" : "off"} />
        ))}
      </span>
      {showLabel ? <span>{info.label}</span> : <span className="sr-only">{info.label}</span>}
    </span>
  );
}

export function Stars({ value, size = 16, label }: { value: number; size?: number; label?: string }) {
  const rounded = Math.round(value * 2) / 2;
  return (
    <span className="stars" role="img" aria-label={label ?? `${value.toFixed(1)} out of 5`}>
      {[1, 2, 3, 4, 5].map((n) => {
        const fill = rounded >= n ? 1 : rounded >= n - 0.5 ? 0.5 : 0;
        return (
          <svg key={n} viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
            <defs>
              <linearGradient id={`half-${n}-${size}`}>
                <stop offset={`${fill * 100}%`} stopColor="currentColor" />
                <stop offset={`${fill * 100}%`} stopColor="currentColor" stopOpacity="0.22" />
              </linearGradient>
            </defs>
            <path
              d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8z"
              fill={`url(#half-${n}-${size})`}
            />
          </svg>
        );
      })}
    </span>
  );
}

export function SeatsBar({ left, total }: { left: number; total: number }) {
  const taken = total - left;
  const pct = total ? Math.round((taken / total) * 100) : 0;
  const tone = left === 0 ? "full" : left <= 3 ? "low" : "ok";
  return (
    <span className={`seats seats-${tone}`}>
      <span className="seats-track" aria-hidden="true">
        <span className="seats-fill" style={{ width: `${pct}%` }} />
      </span>
      <span className="seats-label">{left === 0 ? "Full" : `${left} of ${total} seats left`}</span>
    </span>
  );
}

import { metres } from "../lib/format";

interface Props {
  profile: number[];
  days: number;
  title: string;
}

const W = 800;
const H = 220;
const PAD = { top: 24, right: 16, bottom: 30, left: 16 };

export function buildProfilePath(profile: number[]): { line: string; area: string; max: number; peakIndex: number } {
  const max = Math.max(...profile, 1);
  const min = Math.min(...profile, 0);
  const span = Math.max(max - min, 1);
  const iw = W - PAD.left - PAD.right;
  const ih = H - PAD.top - PAD.bottom;
  const pts = profile.map((v, i) => [
    PAD.left + (i / Math.max(profile.length - 1, 1)) * iw,
    PAD.top + ih - ((v - min) / span) * ih,
  ]);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const area = `${line} L${PAD.left + iw},${H - PAD.bottom} L${PAD.left},${H - PAD.bottom} Z`;
  return { line, area, max, peakIndex: profile.indexOf(max) };
}

/** Elevation profile drawn from the trail's sample points, with day ticks along the base. */
export function ElevationProfile({ profile, days, title }: Props) {
  if (profile.length < 2) return null;
  const { line, area, max, peakIndex } = buildProfilePath(profile);
  const iw = W - PAD.left - PAD.right;
  const peakX = PAD.left + (peakIndex / (profile.length - 1)) * iw;
  const min = Math.min(...profile, 0);
  const peakY = PAD.top + (H - PAD.top - PAD.bottom) * (1 - (max - min) / Math.max(max - min, 1));

  return (
    <figure className="profile">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Elevation profile for ${title}. Highest point ${metres(max)}.`}>
        <defs>
          <linearGradient id="profile-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="var(--neon)" stopOpacity="0.35" />
            <stop offset="1" stopColor="var(--neon)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {Array.from({ length: days + 1 }, (_, d) => {
          const x = PAD.left + (d / days) * iw;
          return (
            <g key={d}>
              <line x1={x} x2={x} y1={PAD.top} y2={H - PAD.bottom} className="profile-grid" />
              {d < days && (
                <text x={x + iw / days / 2} y={H - 8} textAnchor="middle" className="profile-day">
                  Day {d + 1}
                </text>
              )}
            </g>
          );
        })}
        <path d={area} fill="url(#profile-fill)" />
        <path d={line} fill="none" className="profile-line" />
        <circle cx={peakX} cy={peakY} r="5" className="profile-peak" />
        <text x={peakX} y={peakY - 12} textAnchor="middle" className="profile-peak-label">
          {metres(max)}
        </text>
      </svg>
    </figure>
  );
}

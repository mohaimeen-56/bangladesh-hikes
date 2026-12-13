import { useMemo } from "react";

/** Deterministic pseudo-random generator so the contours are stable between renders. */
function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function ring(cx: number, cy: number, r: number, wobble: number[], squash: number): string {
  const steps = wobble.length;
  const pts = wobble.map((w, i) => {
    const a = (i / steps) * Math.PI * 2;
    const rr = r * (1 + w);
    return [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * squash];
  });
  // Closed Catmull-Rom spline through the points, written as cubic Béziers.
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < steps; i++) {
    const p0 = pts[(i - 1 + steps) % steps];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % steps];
    const p3 = pts[(i + 2) % steps];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return `${d}Z`;
}

interface Props {
  seed?: number;
  peaks?: number;
  className?: string;
}

/** Topographic contour lines, drawn procedurally: the map texture behind paper sections. */
export function Topo({ seed = 7, peaks = 3, className = "" }: Props) {
  const paths = useMemo(() => {
    const rand = rng(seed);
    const out: string[] = [];
    for (let p = 0; p < peaks; p++) {
      const cx = 120 + rand() * 960;
      const cy = 80 + rand() * 440;
      const base = Array.from({ length: 9 }, () => (rand() - 0.5) * 0.35);
      const squash = 0.55 + rand() * 0.35;
      for (let k = 1; k <= 9; k++) {
        const wobble = base.map((w) => w * (0.6 + k * 0.08) + (rand() - 0.5) * 0.04);
        out.push(ring(cx, cy, k * (26 + rand() * 6), wobble, squash));
      }
    }
    return out;
  }, [seed, peaks]);

  return (
    <svg className={`topo ${className}`} viewBox="0 0 1200 600" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      {paths.map((d, i) => (
        <path key={i} d={d} fill="none" stroke="currentColor" strokeWidth={i % 3 === 2 ? 1.4 : 0.8} />
      ))}
    </svg>
  );
}

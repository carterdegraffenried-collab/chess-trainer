// Small SVG line chart: thin 2px lines, recessive grid, end labels, and a
// tap/hover crosshair with a tooltip. Colours: validated pair for the dark
// surface (blue #338ced = you, yellow #d28e05 = opponent).
import { useState } from 'preact/hooks';

export interface Series {
  name: string;
  color: string;
  points: { x: number; y: number }[];
}

export const SERIES_YOU = '#338ced';
export const SERIES_OPP = '#d28e05';

interface Props {
  series: Series[];
  yFormat: (y: number) => string;
  xLabel: (x: number) => string;
  yMax?: number;
  height?: number;
  onPick?: (x: number) => void;
  label: string;
}

const W = 340;
const PAD = { l: 34, r: 62, t: 10, b: 22 };

export function LineChart({ series, yFormat, xLabel, yMax, height = 160, onPick, label }: Props) {
  const [hover, setHover] = useState<number | null>(null);
  const xs = series.flatMap((s) => s.points.map((p) => p.x));
  if (!xs.length) return null;
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs, x0 + 1);
  const top = yMax ?? Math.max(...series.flatMap((s) => s.points.map((p) => p.y)), 1);
  const H = height;
  const sx = (x: number) => PAD.l + ((x - x0) / (x1 - x0)) * (W - PAD.l - PAD.r);
  const sy = (y: number) => PAD.t + (1 - Math.max(0, y) / top) * (H - PAD.t - PAD.b);
  const ticks = [0, top / 2, top];
  const path = (s: Series) => s.points.map((p, i) => `${i ? 'L' : 'M'}${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join('');

  function xAt(e: MouseEvent) {
    const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    const x = Math.round(x0 + ((px - PAD.l) / (W - PAD.l - PAD.r)) * (x1 - x0));
    return Math.max(x0, Math.min(x1, x));
  }
  const pick = (e: PointerEvent) => setHover(xAt(e));

  // End labels, nudged apart when the lines finish close together.
  const ends = series
    .filter((s) => s.points.length)
    .map((s) => ({ s, y: sy(s.points[s.points.length - 1].y) }))
    .sort((a, b) => a.y - b.y);
  for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 13) ends[i].y = ends[i - 1].y + 13;

  const at = (s: Series, x: number) => s.points.find((p) => p.x === x);
  return (
    <figure class="chart" aria-label={label}>
      {series.length > 1 && (
        <div class="legend small">
          {series.map((s) => (
            <span>
              <i style={{ background: s.color }} /> {s.name}
            </span>
          ))}
        </div>
      )}
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={label}
        onPointerMove={pick}
        onPointerDown={pick}
        onPointerLeave={() => setHover(null)}
        onClick={(e) => onPick?.(xAt(e))}
      >
        {ticks.map((t) => (
          <g>
            <line x1={PAD.l} x2={W - PAD.r} y1={sy(t)} y2={sy(t)} class="grid" />
            <text x={PAD.l - 4} y={sy(t) + 4} text-anchor="end" class="axis">
              {yFormat(t)}
            </text>
          </g>
        ))}
        <text x={PAD.l} y={H - 4} class="axis">{xLabel(x0)}</text>
        <text x={W - PAD.r} y={H - 4} text-anchor="end" class="axis">{xLabel(x1)}</text>
        {series.map((s) => (
          <path d={path(s)} fill="none" stroke={s.color} stroke-width="2" stroke-linejoin="round" stroke-linecap="round" />
        ))}
        {ends.map(({ s, y }) => (
          <text x={W - PAD.r + 6} y={y + 4} class="end-label">
            {s.name}
          </text>
        ))}
        {hover !== null && (
          <g>
            <line x1={sx(hover)} x2={sx(hover)} y1={PAD.t} y2={H - PAD.b} class="crosshair" />
            {series.map((s) => {
              const p = at(s, hover);
              return p ? <circle cx={sx(p.x)} cy={sy(p.y)} r="4" fill={s.color} stroke="var(--panel)" stroke-width="2" /> : null;
            })}
          </g>
        )}
      </svg>
      <figcaption class="small chart-tip">
        {hover !== null ? (
          <>
            <b>{xLabel(hover)}</b>
            {series.map((s) => {
              const p = at(s, hover);
              return p ? (
                <span>
                  {' '}· {s.name} {yFormat(p.y)}
                </span>
              ) : null;
            })}
            {onPick && <span class="muted"> · tap to jump there</span>}
          </>
        ) : (
          <span class="muted">Touch the chart to read values.</span>
        )}
      </figcaption>
    </figure>
  );
}

/** 9:05 style clock text from seconds. */
export const clockText = (s: number) => {
  const t = Math.max(0, Math.round(s));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};

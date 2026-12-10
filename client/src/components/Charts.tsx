import { useEffect, useState, type ReactNode } from 'react';
import { fmtEur } from '../lib';

export interface Series {
  name: string;
  color: string;
  values: number[];
}

const W = 640;
const H = 240;
const PAD = { l: 56, r: 16, t: 14, b: 28 };

/** Courbe multi-séries en SVG pur. `labels` = une étiquette de date par point. */
export function LineChart({ labels, series, format = fmtEur }: { labels: string[]; series: Series[]; format?: (n: number) => string }) {
  const n = labels.length;
  const max = Math.max(...series.flatMap((s) => s.values), 1) * 1.1;
  const x = (i: number) => (n === 1 ? (PAD.l + W - PAD.r) / 2 : PAD.l + (i / (n - 1)) * (W - PAD.l - PAD.r));
  const y = (v: number) => PAD.t + (1 - v / max) * (H - PAD.t - PAD.b);
  const ticks = [0, 0.5, 1].map((f) => f * max);
  const desc = series.map((s) => `${s.name} : de ${format(s.values[0])} à ${format(s.values[n - 1])}`).join(' ; ');

  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Évolution de la valeur. ${desc}`}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} stroke="var(--color-night-700)" strokeDasharray="3 4" />
            <text x={PAD.l - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="var(--color-gold-500)">{format(t)}</text>
          </g>
        ))}
        {series.map((s) => {
          const pts = s.values.map((v, i) => `${x(i)},${y(v)}`).join(' ');
          return (
            <g key={s.name}>
              {n > 1 && <polyline points={pts} fill="none" stroke={s.color} strokeWidth="2.5" strokeLinejoin="round" />}
              {s.values.map((v, i) => (
                <circle key={i} cx={x(i)} cy={y(v)} r={n === 1 ? 5 : 3} fill={s.color}>
                  <title>{`${labels[i]} — ${s.name} : ${format(v)}`}</title>
                </circle>
              ))}
            </g>
          );
        })}
        <text x={x(0)} y={H - 8} textAnchor={n === 1 ? 'middle' : 'start'} fontSize="11" fill="var(--color-gold-500)">{labels[0]}</text>
        {n > 1 && <text x={x(n - 1)} y={H - 8} textAnchor="end" fontSize="11" fill="var(--color-gold-500)">{labels[n - 1]}</text>}
      </svg>
      <figcaption className="mt-1 flex flex-wrap gap-4 text-xs">
        {series.map((s) => (
          <span key={s.name} className="flex items-center gap-1.5"><i className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: s.color }} />{s.name}</span>
        ))}
      </figcaption>
    </figure>
  );
}

export interface Slice {
  label: string;
  value: number;
  color: string;
  detail?: string;
}

/** Anneau de répartition ; la légende (lisible au clavier et aux lecteurs d'écran) donne les valeurs exactes. */
export function Donut({ slices, centerLabel, centerValue }: { slices: Slice[]; centerLabel: string; centerValue: string }) {
  const total = slices.reduce((n, s) => n + s.value, 0) || 1;
  const R = 52;
  const C = 2 * Math.PI * R;
  let offset = 0;
  return (
    <div className="flex flex-wrap items-center gap-5">
      <svg viewBox="0 0 140 140" className="h-40 w-40 shrink-0" role="img" aria-label={`Répartition : ${slices.map((s) => `${s.label} ${Math.round((s.value / total) * 100)} %`).join(', ')}`}>
        <g transform="rotate(-90 70 70)">
          {slices.map((s) => {
            const len = (s.value / total) * C;
            const el = (
              <circle key={s.label} cx="70" cy="70" r={R} fill="none" stroke={s.color} strokeWidth="18" strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-offset}>
                <title>{`${s.label} : ${Math.round((s.value / total) * 100)} %`}</title>
              </circle>
            );
            offset += len;
            return el;
          })}
        </g>
        <text x="70" y="66" textAnchor="middle" fontSize="11" fill="var(--color-gold-500)">{centerLabel}</text>
        <text x="70" y="84" textAnchor="middle" fontSize="15" fontWeight="600" fill="var(--color-gold-300)">{centerValue}</text>
      </svg>
      <ul className="min-w-40 flex-1 space-y-1 text-sm">
        {slices.map((s) => (
          <li key={s.label} className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2"><i className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} />{s.label}</span>
            <span className="tabular-nums text-gold-500">{Math.round((s.value / total) * 100)} %{s.detail ? ` · ${s.detail}` : ''}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Anneau de progression animé (se remplit à l'affichage). `children` s'affiche au centre. */
export function ProgressRing({
  pct, size = 96, stroke = 8, children, id,
}: {
  pct: number;
  size?: number;
  stroke?: number;
  children?: ReactNode;
  id: string;
}) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const t = requestAnimationFrame(() => setOn(true));
    return () => cancelAnimationFrame(t);
  }, []);
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, pct));
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={`${Math.round(clamped)} %`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <defs>
          <linearGradient id={`ring-${id}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#0ac8b9" />
            <stop offset="0.5" stopColor="#c8aa6e" />
            <stop offset="1" stopColor="#fff3cf" />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(200,170,110,0.15)" strokeWidth={stroke} />
        <circle
          cx={size / 2} cy={size / 2} r={r} fill="none" stroke={`url(#ring-${id})`} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={on ? c * (1 - clamped / 100) : c}
          style={{ transition: 'stroke-dashoffset 1.2s cubic-bezier(.2,.7,.2,1)', filter: 'drop-shadow(0 0 4px rgba(200,170,110,.6))' }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center">{children}</div>
    </div>
  );
}

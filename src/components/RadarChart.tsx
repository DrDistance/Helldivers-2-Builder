import type { RadarAxisKey, RadarScores } from '../data/catalog';
import type { Lang } from '../i18n/ui';
import type { LoadoutTier } from '../utils/analyzer';

interface RadarChartProps {
  radar: RadarScores;
  reference?: RadarScores;
  tier: LoadoutTier;
  lang: Lang;
  size?: number;
  compact?: boolean;
}

const AXES: Array<{ key: RadarAxisKey; zh: string; en: string }> = [
  { key: 'crowdClear', zh: '清杂', en: 'Crowd' },
  { key: 'antiTank', zh: '反甲', en: 'AT' },
  { key: 'demolition', zh: '拆迁', en: 'Demo' },
  { key: 'control', zh: '控场', en: 'Control' },
  { key: 'sustain', zh: '续航', en: 'Sustain' },
  { key: 'selfDefense', zh: '防身', en: 'Defense' },
];

const TIER_COLORS: Record<LoadoutTier, { stroke: string; fill: string }> = {
  shen: { stroke: '#FFE800', fill: 'rgba(255, 232, 0, 0.24)' },
  hang: { stroke: '#3FB950', fill: 'rgba(63, 185, 80, 0.24)' },
  zhong: { stroke: '#38BDF8', fill: 'rgba(56, 189, 248, 0.22)' },
  yong: { stroke: '#94A3B8', fill: 'rgba(148, 163, 184, 0.20)' },
  lao: { stroke: '#F85149', fill: 'rgba(248, 81, 73, 0.24)' },
  luan: { stroke: '#FF7B00', fill: 'rgba(255, 123, 0, 0.26)' },
};

export function RadarChart({
  radar,
  reference,
  tier,
  lang,
  size = 236,
  compact = false,
}: RadarChartProps) {
  const cx = size / 2;
  const cy = size / 2;
  const radius = compact ? size * 0.31 : size * 0.33;
  const labelRadius = compact ? size * 0.43 : size * 0.44;

  const pointAt = (index: number, ratio: number): [number, number] => {
    const angle = (-Math.PI / 2) + (index * Math.PI * 2) / AXES.length;
    return [cx + Math.cos(angle) * radius * ratio, cy + Math.sin(angle) * radius * ratio];
  };

  const toPoints = (scores: RadarScores): string =>
    AXES.map((ax, idx) => {
      const [x, y] = pointAt(idx, Math.max(0, Math.min(10, scores[ax.key])) / 10);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(' ');

  const rings = [0.2, 0.4, 0.6, 0.8, 1.0];
  const palette = TIER_COLORS[tier];

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className="select-none shrink-0"
      role="img"
      aria-label="6-Axis Tactical Radar"
    >
      {/* Concentric hexagonal grid */}
      {rings.map((r) => (
        <polygon
          key={r}
          points={AXES.map((_, idx) => {
            const [x, y] = pointAt(idx, r);
            return `${x.toFixed(1)},${y.toFixed(1)}`;
          }).join(' ')}
          fill="none"
          stroke={r === 1 ? '#364254' : '#232C38'}
          strokeWidth={r === 1 ? 1.2 : 0.8}
        />
      ))}

      {/* Axis spokes */}
      {AXES.map((ax, idx) => {
        const [x, y] = pointAt(idx, 1);
        return (
          <line
            key={ax.key}
            x1={cx}
            y1={cy}
            x2={x}
            y2={y}
            stroke="#232C38"
            strokeWidth={0.9}
          />
        );
      })}

      {/* Optional front reference polygon */}
      {reference && (
        <polygon
          points={toPoints(reference)}
          fill="none"
          stroke="#38BDF8"
          strokeOpacity={0.55}
          strokeWidth={1.3}
          strokeDasharray="4 3"
        />
      )}

      {/* Loadout polygon */}
      <polygon
        points={toPoints(radar)}
        fill={palette.fill}
        stroke={palette.stroke}
        strokeWidth={2}
        strokeLinejoin="round"
      />

      {/* Vertex dots */}
      {AXES.map((ax, idx) => {
        const [x, y] = pointAt(idx, Math.max(0, Math.min(10, radar[ax.key])) / 10);
        return (
          <circle
            key={ax.key}
            cx={x}
            cy={y}
            r={compact ? 2.4 : 3}
            fill={palette.stroke}
          />
        );
      })}

      {/* Labels & numeric scores */}
      {AXES.map((ax, idx) => {
        const angle = (-Math.PI / 2) + (indexAngle(idx));
        const lx = cx + Math.cos(angle) * labelRadius;
        const ly = cy + Math.sin(angle) * labelRadius;
        const label = lang === 'zh' ? ax.zh : ax.en;
        const score = radar[ax.key].toFixed(1);
        return (
          <g key={ax.key}>
            <text
              x={lx}
              y={ly - (compact ? 2 : 4)}
              textAnchor="middle"
              dominantBaseline="central"
              fill="#CBD5E1"
              fontSize={compact ? 10 : 11}
              fontWeight={600}
            >
              {label}
            </text>
            <text
              x={lx}
              y={ly + (compact ? 9 : 10)}
              textAnchor="middle"
              dominantBaseline="central"
              fill={palette.stroke}
              fontSize={compact ? 9 : 10}
              fontFamily="JetBrains Mono, monospace"
              fontWeight={700}
            >
              {score}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function indexAngle(index: number): number {
  return (index * Math.PI * 2) / 6;
}

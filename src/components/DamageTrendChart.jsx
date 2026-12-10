import { useTranslation } from '../i18n/useTranslation.js';

/** Lightweight inline SVG trend chart of visible symptom percentage across check-ins. */
export default function DamageTrendChart({ checkins = [], recoveryThreshold = 0.02 }) {
  const { t } = useTranslation();

  if (!checkins.length) return null;

  const width = 560;
  const height = 200;
  const pad = { top: 20, right: 24, bottom: 38, left: 44 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const values = checkins.map((item) => Math.max(0, Math.min(100, item.damageFraction * 100)));
  const thresholdPct = recoveryThreshold * 100;
  const maxY = Math.max(10, Math.ceil(Math.max(...values, thresholdPct) / 10) * 10);

  const xFor = (idx) =>
    checkins.length === 1
      ? pad.left + plotW / 2
      : pad.left + (idx / (checkins.length - 1)) * plotW;
  const yFor = (val) => pad.top + plotH - (val / maxY) * plotH;

  const points = values.map((val, idx) => `${xFor(idx).toFixed(1)},${yFor(val).toFixed(1)}`);
  const thresholdY = yFor(thresholdPct);

  return (
    <div className="fg-trend-chart-wrap">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="fg-trend-svg"
        role="img"
        aria-label={t('recovery.detail.chartAria')}
      >
        {[0, 0.5, 1].map((ratio) => {
          const val = Math.round(maxY * ratio);
          const y = yFor(val);
          return (
            <g key={ratio}>
              <line
                x1={pad.left}
                x2={width - pad.right}
                y1={y}
                y2={y}
                stroke="var(--color-border)"
                strokeWidth="1"
              />
              <text
                x={pad.left - 8}
                y={y + 4}
                textAnchor="end"
                fontSize="11"
                fill="var(--color-text-muted)"
              >
                {val}%
              </text>
            </g>
          );
        })}

        <line
          x1={pad.left}
          x2={width - pad.right}
          y1={thresholdY}
          y2={thresholdY}
          stroke="var(--risk-low)"
          strokeDasharray="5 4"
          strokeWidth="1.5"
        />
        <text
          x={width - pad.right}
          y={Math.max(pad.top + 10, thresholdY - 5)}
          textAnchor="end"
          fontSize="10"
          fill="var(--risk-low)"
        >
          {t('recovery.detail.targetThreshold', { value: thresholdPct.toFixed(0) })}
        </text>

        {checkins.length > 1 && (
          <polyline
            fill="none"
            stroke="var(--color-primary)"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={points.join(' ')}
          />
        )}

        {values.map((val, idx) => {
          const cx = xFor(idx);
          const cy = yFor(val);
          const dateStr = new Date(checkins[idx].takenAt).toLocaleDateString(undefined, {
            month: 'short',
            day: 'numeric',
          });
          return (
            <g key={checkins[idx].id || idx}>
              <circle
                cx={cx}
                cy={cy}
                r="5.5"
                fill="var(--color-surface)"
                stroke="var(--color-primary)"
                strokeWidth="3"
              />
              <text
                x={cx}
                y={cy - 10}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fill="var(--color-text)"
              >
                {val.toFixed(1)}%
              </text>
              <text
                x={cx}
                y={height - 12}
                textAnchor="middle"
                fontSize="11"
                fill="var(--color-text-muted)"
              >
                {`#${idx + 1} · ${dateStr}`}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

import {
  Activity,
  Archive,
  CheckCircle2,
  PauseCircle,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { useTranslation } from '../i18n/useTranslation.js';

const STATUS_CONFIG = {
  active: {
    color: 'var(--color-primary)',
    background: 'var(--color-primary-tint)',
    Icon: Activity,
    key: 'recovery.status.active',
  },
  improving: {
    color: 'var(--risk-low)',
    background: 'var(--risk-low-tint)',
    Icon: TrendingDown,
    key: 'recovery.status.improving',
  },
  stalled: {
    color: 'var(--risk-medium-text)',
    background: 'var(--risk-medium-tint)',
    Icon: PauseCircle,
    key: 'recovery.status.stalled',
  },
  worsening: {
    color: 'var(--risk-high)',
    background: 'var(--risk-high-tint)',
    Icon: TrendingUp,
    key: 'recovery.status.worsening',
  },
  recovered: {
    color: 'var(--risk-low)',
    background: 'var(--risk-low-tint)',
    Icon: CheckCircle2,
    key: 'recovery.status.recovered',
  },
  closed: {
    color: 'var(--color-text-muted)',
    background: 'var(--color-bg)',
    Icon: Archive,
    key: 'recovery.status.closed',
  },
};

/** Accessible status badge combining icon, colour, and text label. */
export default function CaseStatusBadge({ status = 'active' }) {
  const { t } = useTranslation();
  const cfg = STATUS_CONFIG[status] || STATUS_CONFIG.active;
  const { Icon, color, background, key } = cfg;
  const label = t(key);

  return (
    <span
      className={`fg-case-status-badge fg-case-status-${status}`}
      aria-label={`${t('common.status')}: ${label}`}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        color,
        background,
        border: `1px solid ${color}`,
        borderRadius: 999,
        padding: '4px 10px',
        fontWeight: 700,
        fontSize: 13,
        lineHeight: 1.2,
      }}
    >
      <Icon aria-hidden="true" size={15} />
      <span>{label}</span>
    </span>
  );
}

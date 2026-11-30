import { CircleHelp, ShieldCheck, ShieldAlert, ShieldX } from 'lucide-react';
import { useTranslation } from '../i18n/useTranslation.js';

const riskStyles = {
  Low: ['var(--risk-low)', 'var(--risk-low-tint)', ShieldCheck, 'common.riskLevel.low'],
  Medium: ['var(--risk-medium)', 'var(--risk-medium-tint)', ShieldAlert, 'common.riskLevel.medium'],
  High: ['var(--risk-high)', 'var(--risk-high-tint)', ShieldX, 'common.riskLevel.high'],
  Unknown: ['var(--color-text-muted)', 'var(--color-bg)', CircleHelp, 'common.riskLevel.unknown'],
};

const severityLabels = {
  Low: 'common.severityLevel.low',
  Medium: 'common.severityLevel.medium',
  High: 'common.severityLevel.high',
  Unknown: 'common.severityLevel.unknown',
};

/** Risk and severity use distinct labels with a shared visual scale. */
export default function RiskBadge({ level = 'Low', category = 'risk' }) {
  const { t } = useTranslation();
  const displayLevel = category === 'severity' && !severityLabels[level] ? 'Unknown' : level;
  const [riskColor, background, Icon, riskLabel] = riskStyles[displayLevel] || riskStyles.Low;
  const label = category === 'severity'
    ? severityLabels[displayLevel]
    : riskLabel;
  const color = displayLevel === 'Medium' ? 'var(--risk-medium-text)' : riskColor;
  return (
    <span
      aria-label={category === 'severity'
        ? `${t('common.severity')}: ${t(label)}`
        : t('common.riskLevel.ariaLabel', { level: t(label) })}
      style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color, background, borderRadius: 999, padding: '5px 10px', fontWeight: 700, fontSize: 13 }}
    >
      <Icon aria-hidden="true" size={16} />
      {t(label)}
    </span>
  );
}

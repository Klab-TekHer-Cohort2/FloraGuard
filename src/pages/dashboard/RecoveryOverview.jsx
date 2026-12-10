import { useEffect, useState } from 'react';
import { Activity, CheckCircle2, Clock, PauseCircle, Sprout, TrendingDown, TrendingUp } from 'lucide-react';
import { getRecoverySummary } from '../../api.js';
import { PROBLEM_TRANSLATION_KEYS } from '../../config.js';
import { useTranslation } from '../../i18n/useTranslation.js';
import Alert from '../../components/Alert.jsx';
import Button from '../../components/Button.jsx';
import Card from '../../components/Card.jsx';
import Skeleton from '../../components/Skeleton.jsx';

const PROBLEM_LABELS = {
  healthy: 'Healthy',
  spider_mite: 'Spider mite',
  thrips: 'Thrips',
  powdery_mildew: 'Powdery mildew',
  downy_mildew: 'Downy mildew',
  grey_mould: 'Grey mould (Botrytis)',
  black_spot: 'Black spot',
};

export default function RecoveryOverview() {
  const { t } = useTranslation();
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setError('');
    getRecoverySummary()
      .then((data) => { if (active) setSummary(data); })
      .catch((err) => { if (active) setError(err instanceof Error ? err.message : t('errors.loadFailed')); });
    return () => { active = false; };
  }, [attempt, t]);

  return (
    <main className="fg-page fg-dashboard-content fg-recovery-dashboard">
      <header className="fg-page-heading">
        <div>
          <span className="fg-eyebrow"><Sprout size={15} />{t('recovery.dashboard.workspace')}</span>
          <h1>{t('recovery.dashboard.title')}</h1>
          <p>{t('recovery.dashboard.subtitle')}</p>
        </div>
      </header>

      <Alert
        variant="info"
        title={t('recovery.dashboard.privacyTitle')}
        message={t('recovery.dashboard.privacyMessage')}
      />

      {error && (
        <Alert variant="error" title={t('errors.loadFailed')} message={error}>
          <Button size="sm" onClick={() => setAttempt((v) => v + 1)}>{t('common.retry')}</Button>
        </Alert>
      )}

      {!summary && !error ? (
        <div className="fg-kpi-grid">
          <Skeleton variant="block" style={{ height: 108 }} />
          <Skeleton variant="block" style={{ height: 108 }} />
          <Skeleton variant="block" style={{ height: 108 }} />
          <Skeleton variant="block" style={{ height: 108 }} />
        </div>
      ) : summary && (
        <>
          <section className="fg-kpi-grid" aria-label={t('recovery.dashboard.title')}>
            <Card className="fg-kpi-card">
              <span className="fg-kpi-icon"><Activity size={18} /></span>
              <strong>{summary.active_cases}</strong>
              <span>{t('recovery.dashboard.activeCases')}</span>
              <small className="text-muted">{t('recovery.dashboard.totalCases', { count: summary.total_cases })}</small>
            </Card>
            <Card className="fg-kpi-card">
              <span className="fg-kpi-icon"><TrendingDown size={18} /></span>
              <strong>{summary.status_percentages.improving}%</strong>
              <span>{t('recovery.status.improving')}</span>
              <small className="text-muted">{summary.status_counts.improving || 0} {t('recovery.dashboard.casesUnit')}</small>
            </Card>
            <Card className="fg-kpi-card">
              <span className="fg-kpi-icon"><PauseCircle size={18} /></span>
              <strong>{summary.status_percentages.stalled}%</strong>
              <span>{t('recovery.status.stalled')}</span>
              <small className="text-muted">{summary.status_counts.stalled || 0} {t('recovery.dashboard.casesUnit')}</small>
            </Card>
            <Card className="fg-kpi-card">
              <span className="fg-kpi-icon"><TrendingUp size={18} /></span>
              <strong>{summary.status_percentages.worsening}%</strong>
              <span>{t('recovery.status.worsening')}</span>
              <small className="text-muted">{summary.status_counts.worsening || 0} {t('recovery.dashboard.casesUnit')}</small>
            </Card>
            <Card className="fg-kpi-card">
              <span className="fg-kpi-icon"><CheckCircle2 size={18} /></span>
              <strong>{summary.status_percentages.recovered}%</strong>
              <span>{t('recovery.status.recovered')}</span>
              <small className="text-muted">{summary.status_counts.recovered || 0} {t('recovery.dashboard.casesUnit')}</small>
            </Card>
            <Card className="fg-kpi-card">
              <span className="fg-kpi-icon"><Clock size={18} /></span>
              <strong>{summary.median_days_to_recovered ?? '—'}</strong>
              <span>{t('recovery.dashboard.medianDays')}</span>
              <small className="text-muted">{t('recovery.dashboard.medianDaysUnit')}</small>
            </Card>
          </section>

          <section className="fg-recovery-visual-grid">
            <Card>
              <h2>{t('recovery.dashboard.byProblem')}</h2>
              {Object.keys(summary.counts_by_problem).length === 0 ? (
                <p className="text-muted">{t('recovery.dashboard.empty')}</p>
              ) : (
                <ul className="fg-aggregate-list">
                  {Object.entries(summary.counts_by_problem).map(([prob, count]) => {
                    const label = PROBLEM_LABELS[prob];
                    const key = label ? PROBLEM_TRANSLATION_KEYS[label] : 'common.unknown';
                    return (
                      <li key={prob}>
                        <span>{t(key)}</span>
                        <strong>{count}</strong>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>

            <Card>
              <h2>{t('recovery.dashboard.byZone')}</h2>
              {Object.keys(summary.counts_by_zone).length === 0 ? (
                <p className="text-muted">{t('recovery.dashboard.empty')}</p>
              ) : (
                <ul className="fg-aggregate-list">
                  {Object.entries(summary.counts_by_zone).map(([zone, count]) => (
                    <li key={zone}>
                      <span>{zone}</span>
                      <strong>{count}</strong>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </section>

          <p className="fg-prototype-note">{summary.prototype_notice}</p>
        </>
      )}
    </main>
  );
}

import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  CalendarClock,
  Info,
  Plus,
  Search,
  Sprout,
  WifiOff,
} from 'lucide-react';
import {
  getQueuedCaseCheckins,
  getRecoveryCase,
  getStoredRecoveryCases,
} from '../../api.js';
import { PROBLEM_TRANSLATION_KEYS } from '../../config.js';
import { useTranslation } from '../../i18n/useTranslation.js';
import Alert from '../../components/Alert.jsx';
import Button from '../../components/Button.jsx';
import Card from '../../components/Card.jsx';
import CaseStatusBadge from '../../components/CaseStatusBadge.jsx';
import EmptyState from '../../components/EmptyState.jsx';
import Skeleton from '../../components/Skeleton.jsx';

function problemKey(label) {
  return PROBLEM_TRANSLATION_KEYS[label] || 'common.unknown';
}

function isCheckDue(nextCheckDue, status) {
  if (!nextCheckDue || status === 'recovered' || status === 'closed') return false;
  return new Date(nextCheckDue).getTime() <= Date.now();
}

export default function RecoveryList() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [storedCases, setStoredCases] = useState(() => getStoredRecoveryCases());
  const [liveCases, setLiveCases] = useState({});
  const [pendingQueue, setPendingQueue] = useState([]);
  const [loading, setLoading] = useState(true);
  const [lookupCode, setLookupCode] = useState('');

  const loadCases = useCallback(async () => {
    const saved = getStoredRecoveryCases();
    setStoredCases(saved);
    const queued = await getQueuedCaseCheckins();
    setPendingQueue(queued);
    if (!saved.length) {
      setLiveCases({});
      setLoading(false);
      return;
    }
    setLoading(true);
    const entries = await Promise.all(
      saved.map(async (item) => {
        try {
          const data = await getRecoveryCase(item.caseCode);
          return [item.caseCode, { data, error: null }];
        } catch (err) {
          return [item.caseCode, { data: null, error: err instanceof Error ? err.message : 'Unavailable' }];
        }
      }),
    );
    setLiveCases(Object.fromEntries(entries));
    setLoading(false);
  }, []);

  useEffect(() => {
    loadCases();
    const onSync = () => loadCases();
    window.addEventListener('fg-recovery-synced', onSync);
    return () => window.removeEventListener('fg-recovery-synced', onSync);
  }, [loadCases]);

  const handleLookup = (event) => {
    event.preventDefault();
    const trimmed = lookupCode.trim().toUpperCase();
    if (!trimmed) return;
    navigate(`/grower/recovery/${encodeURIComponent(trimmed)}`);
  };

  return (
    <main className="fg-recovery-page">
      <header className="fg-page-heading fg-recovery-heading">
        <div>
          <span className="fg-eyebrow"><Sprout size={15} />{t('recovery.eyebrow')}</span>
          <h1>{t('recovery.list.title')}</h1>
          <p>{t('recovery.list.subtitle')}</p>
        </div>
        <Link to="/grower/recovery/new" className="fg-recovery-new-link">
          <Button><Plus size={18} />{t('recovery.list.startCase')}</Button>
        </Link>
      </header>

      <Alert
        variant="info"
        title={t('recovery.list.deviceOnlyTitle')}
        message={t('recovery.list.deviceOnlyMessage')}
      />

      {pendingQueue.length > 0 && (
        <Alert
          variant="warning"
          title={t('recovery.offline.pendingTitle', { count: pendingQueue.length })}
          message={t('recovery.offline.pendingMessage')}
        />
      )}

      <Card className="fg-recovery-lookup-card">
        <form onSubmit={handleLookup} className="fg-recovery-lookup-form">
          <label htmlFor="fg-case-lookup" className="fg-recovery-lookup-label">
            <Search size={16} />
            <span>{t('recovery.list.lookupLabel')}</span>
          </label>
          <div className="fg-recovery-lookup-row">
            <input
              id="fg-case-lookup"
              type="text"
              value={lookupCode}
              onChange={(event) => setLookupCode(event.target.value)}
              placeholder={t('recovery.list.lookupPlaceholder')}
              className="fg-input"
            />
            <Button type="submit" variant="secondary" size="sm">
              {t('recovery.list.lookupButton')}
            </Button>
          </div>
        </form>
      </Card>

      {loading && storedCases.length > 0 ? (
        <div className="fg-recovery-list">
          <Skeleton variant="block" style={{ height: 112 }} />
          <Skeleton variant="block" style={{ height: 112 }} />
        </div>
      ) : storedCases.length === 0 ? (
        <EmptyState
          icon={Sprout}
          title={t('recovery.list.emptyTitle')}
          message={t('recovery.list.emptyMessage')}
          actionLabel={t('recovery.list.startCase')}
          onAction={() => navigate('/grower/recovery/new')}
        />
      ) : (
        <section className="fg-recovery-list" aria-label={t('recovery.list.title')}>
          {storedCases.map((saved) => {
            const live = liveCases[saved.caseCode]?.data;
            const loadErr = liveCases[saved.caseCode]?.error;
            const status = live?.status || 'active';
            const checkDue = live ? isCheckDue(live.nextCheckDue, status) : false;
            const queuedForCase = pendingQueue.filter((item) => item.caseCode === saved.caseCode).length;

            return (
              <Link
                key={saved.caseCode}
                to={`/grower/recovery/${encodeURIComponent(saved.caseCode)}`}
                className="fg-recovery-card-link"
              >
                <Card className="fg-recovery-card">
                  <div className="fg-recovery-card-top">
                    <div>
                      <span className="fg-case-code">{saved.caseCode}</span>
                      <h2>{t(problemKey(live?.problemLabel))}</h2>
                      <p className="text-muted">
                        {t('common.zone')}: {live?.area || saved.area}
                        {live ? ` · ${t('recovery.list.checkinCount', { count: live.checkins.length })}` : ''}
                      </p>
                    </div>
                    <div className="fg-recovery-card-badges">
                      <CaseStatusBadge status={status} />
                      {checkDue && (
                        <span className="fg-check-due-pill">
                          <CalendarClock size={14} />
                          {t('recovery.list.checkDue')}
                        </span>
                      )}
                      {queuedForCase > 0 && (
                        <span className="fg-offline-pill">
                          <WifiOff size={14} />
                          {t('recovery.offline.queuedCount', { count: queuedForCase })}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="fg-recovery-card-footer">
                    {live ? (
                      <span>
                        {live.measurable
                          ? t('recovery.detail.healingSummary', { percent: live.healingPercent })
                          : t('recovery.detail.notEnoughDamage')}
                      </span>
                    ) : loadErr ? (
                      <span className="text-muted"><Info size={14} /> {loadErr}</span>
                    ) : null}
                    <span className="fg-recovery-open-link">
                      {t('recovery.list.openCase')} <ArrowRight size={16} />
                    </span>
                  </div>
                </Card>
              </Link>
            );
          })}
        </section>
      )}
    </main>
  );
}

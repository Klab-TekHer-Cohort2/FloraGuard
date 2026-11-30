import { lazy, Suspense, useEffect, useState } from 'react';
import { MapPinned, ShieldAlert, ShieldCheck, ShieldX } from 'lucide-react';
import { getAreaRisk } from '../../api.js';
import { AREA_NAME } from '../../config.js';
import { useTranslation } from '../../i18n/useTranslation.js';
import Skeleton from '../../components/Skeleton.jsx';
import Alert from '../../components/Alert.jsx';
import EmptyState from '../../components/EmptyState.jsx';
import Button from '../../components/Button.jsx';

const ZoneMap = lazy(() => import('../../components/ZoneMap.jsx'));
const legend = [['Low', ShieldCheck], ['Medium', ShieldAlert], ['High', ShieldX]];

export default function CommunityMap() {
  const { t } = useTranslation();
  const [zones, setZones] = useState(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setError(false);
    getAreaRisk().then((items) => { if (active) setZones(items); }).catch((loadError) => {
      console.error('[CommunityMap] Could not load area risk', loadError);
      if (active) setError(true);
    });
    return () => { active = false; };
  }, [attempt]);
  const hasSampleData = (zones || []).some((zone) => zone.containsSampleData);
  return <div className="fg-grid" style={{ gap: 16 }}>
    <header className="fg-page-heading fg-grower-map-heading">
      <div>
        <span className="fg-eyebrow"><MapPinned size={15} />{AREA_NAME}</span>
        <h1>{t('grower.map.title')}</h1>
        <p>{t('grower.map.subtitle')}</p>
      </div>
    </header>
    {hasSampleData && <div className="fg-demo-notice" role="note">{t('app.demoData')}</div>}
    {error && <Alert variant="error" title={t('errors.loadFailed')}>
      <Button size="sm" onClick={() => setAttempt((value) => value + 1)}>{t('common.retry')}</Button>
    </Alert>}
    {!zones && !error ? <Skeleton variant="block" style={{ height: 480 }} /> : zones?.length === 0 ? <EmptyState title={t('dashboard.map.emptyTitle')} message={t('dashboard.map.emptyMessage')} /> : zones && <>
      <Suspense fallback={<Skeleton variant="block" style={{ height: 480 }} />}><ZoneMap zones={zones} ariaLabel={t('grower.map.ariaMapContainer')} /></Suspense>
      <section aria-label={t('grower.map.legend')} style={{ display: 'flex', flexWrap: 'wrap', gap: 16 }}>
        <strong>{t('grower.map.legend')}:</strong>{legend.map(([level, Icon]) => <span key={level} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: level === 'Medium' ? 'var(--risk-medium-text)' : `var(--risk-${level.toLowerCase()})` }}><Icon size={17} />{t(`grower.map.legend${level}`)}</span>)}
      </section>
    </>}
  </div>;
}

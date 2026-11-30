import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { CircleHelp, MapPinned, ShieldAlert, ShieldCheck, ShieldX } from 'lucide-react';
import { getAreaRisk } from '../../api.js';
import { AREA_NAME } from '../../config.js';
import { useTranslation } from '../../i18n/useTranslation.js';
import RiskBadge from '../../components/RiskBadge.jsx';
import Card from '../../components/Card.jsx';
import Skeleton from '../../components/Skeleton.jsx';
import Alert from '../../components/Alert.jsx';
import Button from '../../components/Button.jsx';
import EmptyState from '../../components/EmptyState.jsx';

const ZoneMap = lazy(() => import('../../components/ZoneMap.jsx'));
const riskLevels = ['All', 'Low', 'Medium', 'High', 'Unknown'];
const legend = [['Low', ShieldCheck], ['Medium', ShieldAlert], ['High', ShieldX], ['Unknown', CircleHelp]];
const ranges = { all: 0, '7': 7, '30': 30 };

export default function MapView() {
  const { t } = useTranslation();
  const [zones, setZones] = useState(null);
  const [risk, setRisk] = useState('All');
  const [range, setRange] = useState('all');
  const [concern, setConcern] = useState('all');
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const mapRef = useRef(null);

  useEffect(() => {
    let active = true;
    getAreaRisk().then((items) => {
      if (active) {
        setZones(items);
        setError(false);
      }
    }).catch((loadError) => {
      console.error('[MapView] Could not load community areas', loadError);
      if (active) setError(true);
    });
    return () => { active = false; };
  }, [attempt]);

  const visibleZones = useMemo(() => (zones || []).filter((zone) => {
    const riskMatches = risk === 'All' || zone.riskLevel === risk;
    const concernMatches = concern === 'all'
      || (concern === 'reported' ? Boolean(zone.reportedConcern) : !zone.reportedConcern);
    const days = ranges[range];
    const updateTime = zone.lastUpdate ? new Date(zone.lastUpdate).getTime() : NaN;
    const dateMatches = !days
      || (Number.isFinite(updateTime) && updateTime >= Date.now() - days * 86400000);
    return riskMatches && concernMatches && dateMatches;
  }), [zones, risk, range, concern]);
  const hasSampleData = (zones || []).some((zone) => zone.containsSampleData);

  return <main className="fg-page fg-dashboard-content fg-map-page">
    <header className="fg-page-heading">
      <div>
        <span className="fg-eyebrow"><MapPinned size={15} />{AREA_NAME}</span>
        <h1>{t('dashboard.map.title')}</h1>
        <p>{t('dashboard.map.subtitle')}</p>
      </div>
    </header>

    {hasSampleData && <div className="fg-demo-notice" role="note">{t('app.demoData')}</div>}
    {error && <Alert variant="error" title={t('errors.loadFailed')}>
      <Button size="sm" onClick={() => setAttempt((value) => value + 1)}>{t('common.retry')}</Button>
    </Alert>}

    <Card className="fg-map-filters">
      <label>{t('dashboard.map.filterLabel')}
        <select value={risk} onChange={(event) => setRisk(event.target.value)}>
          {riskLevels.map((level) => <option key={level} value={level}>{t(level === 'All' ? 'dashboard.map.filterAll' : `dashboard.map.filter${level}`)}</option>)}
        </select>
      </label>
      <label>{t('dashboard.map.filterDate')}
        <select value={range} onChange={(event) => setRange(event.target.value)}>
          <option value="all">{t('dashboard.map.filterDateAll')}</option>
          <option value="7">{t('dashboard.map.filterDate7')}</option>
          <option value="30">{t('dashboard.map.filterDate30')}</option>
        </select>
      </label>
      <label>{t('dashboard.map.filterConcern')}
        <select value={concern} onChange={(event) => setConcern(event.target.value)}>
          <option value="all">{t('dashboard.map.filterConcernAll')}</option>
          <option value="reported">{t('dashboard.map.filterConcernReported')}</option>
          <option value="none">{t('dashboard.map.filterConcernNone')}</option>
        </select>
      </label>
    </Card>

    {!zones && !error
      ? <Skeleton variant="block" style={{ height: 480 }} />
      : zones && !zones.length
        ? <EmptyState title={t('dashboard.map.emptyTitle')} message={t('dashboard.map.emptyMessage')} />
        : zones && <div className="fg-map-layout">
          <aside className="fg-zone-list" aria-label={t('dashboard.map.zonePanelAriaLabel')}>
            <div className="fg-zone-list-heading"><h2>{t('dashboard.map.zonesPanel')}</h2><span>{visibleZones.length}</span></div>
            {visibleZones.length
              ? visibleZones.map((zone) => <Card
                key={zone.id}
                className="fg-zone-card"
                padding={14}
                onClick={() => mapRef.current?.flyToZone(zone)}
                aria-label={t('dashboard.map.flyToZone')}
              >
                <strong>{zone.name}</strong>
                <RiskBadge level={zone.riskLevel} />
                <small>{t('grower.map.popupReports', { days: zone.riskWindowDays ?? 7 })}</small>
                {zone.lastUpdate && <small>{t('grower.map.popupLastUpdate')}: {new Date(zone.lastUpdate).toLocaleDateString()}</small>}
              </Card>)
              : <p className="fg-empty-copy">{t('dashboard.map.noFilteredAreas')}</p>}
          </aside>
          <div className="fg-map-panel">
            <Suspense fallback={<Skeleton variant="block" style={{ height: 500 }} />}>
              <ZoneMap ref={mapRef} zones={visibleZones} ariaLabel={t('dashboard.map.ariaMapContainer')} popupPrefix="dashboard.map" />
            </Suspense>
            <section aria-label={t('dashboard.map.legend')} className="fg-map-legend">
              <strong>{t('dashboard.map.legend')}:</strong>
              {legend.map(([level, Icon]) => <span key={level} className={`is-${level.toLowerCase()}`}>
                <Icon size={17} />{t(`dashboard.map.legend${level}`)}
              </span>)}
            </section>
          </div>
        </div>}
    <p className="fg-map-disclaimer">{t('dashboard.map.dataDisclaimer')}</p>
  </main>;
}

import { useEffect, useMemo, useState } from 'react';
import { CloudSun, Droplets, Info, MapPin, Thermometer } from 'lucide-react';
import { getAreaRisk } from '../../api.js';
import { useTranslation } from '../../i18n/useTranslation.js';
import Card from '../../components/Card.jsx';
import RiskBadge from '../../components/RiskBadge.jsx';
import Skeleton from '../../components/Skeleton.jsx';
import Alert from '../../components/Alert.jsx';
import Button from '../../components/Button.jsx';

function formatObservation(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toLocaleString();
}

export default function WeatherInsights() {
  const { t } = useTranslation();
  const [zones, setZones] = useState(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    getAreaRisk().then((items) => {
      if (active) {
        setZones(items);
        setError(false);
      }
    }).catch((loadError) => {
      console.error('[WeatherInsights] Could not load area observations', loadError);
      if (active) setError(true);
    });
    return () => { active = false; };
  }, [attempt]);

  const observations = useMemo(
    () => (zones || []).filter((zone) => zone.weather),
    [zones]
  );
  const averageTemperature = observations.length
    ? observations.reduce((sum, zone) => sum + zone.weather.temp, 0) / observations.length
    : null;
  const averageHumidity = observations.length
    ? observations.reduce((sum, zone) => sum + zone.weather.humidity, 0) / observations.length
    : null;
  const hasSampleData = (zones || []).some((zone) => zone.containsSampleData);

  return <main className="fg-page fg-dashboard-content fg-weather-page">
    <header className="fg-page-heading">
      <div>
        <span className="fg-eyebrow"><CloudSun size={15} />{t('dashboard.weather.observedConditions')}</span>
        <h1>{t('dashboard.weather.title')}</h1>
        <p>{t('dashboard.weather.subtitle')}</p>
      </div>
    </header>

    {hasSampleData && <div className="fg-demo-notice" role="note">{t('app.demoData')}</div>}
    <div className="fg-observation-notice">
      <Info size={19} />
      <p>{t('dashboard.weather.observationNotice')}</p>
    </div>
    <div className="fg-weather-history-note">{t('dashboard.weather.conditionsUnavailable')} {t('dashboard.weather.historyUnavailable')}</div>

    {error && <Alert variant="error" title={t('errors.loadFailed')}>
      <Button size="sm" onClick={() => setAttempt((value) => value + 1)}>{t('common.retry')}</Button>
    </Alert>}

    <section className="fg-weather-stats" aria-label={t('dashboard.weather.summary')}>
      <Card className="fg-weather-stat">
        <span className="fg-weather-stat-icon"><MapPin size={19} /></span>
        <span><small>{t('dashboard.weather.areasObserved')}</small><strong>{zones === null && !error ? <Skeleton style={{ width: 40 }} /> : error ? t('common.unknown') : observations.length}</strong></span>
      </Card>
      <Card className="fg-weather-stat">
        <span className="fg-weather-stat-icon"><Thermometer size={19} /></span>
        <span><small>{t('dashboard.weather.averageTemperature')}</small><strong>{zones === null && !error ? <Skeleton style={{ width: 64 }} /> : averageTemperature == null ? t('common.unknown') : `${averageTemperature.toFixed(1)}°C`}</strong></span>
      </Card>
      <Card className="fg-weather-stat">
        <span className="fg-weather-stat-icon"><Droplets size={19} /></span>
        <span><small>{t('dashboard.weather.averageHumidity')}</small><strong>{zones === null && !error ? <Skeleton style={{ width: 64 }} /> : averageHumidity == null ? t('common.unknown') : `${averageHumidity.toFixed(0)}%`}</strong></span>
      </Card>
    </section>

    <section className="fg-weather-observations">
      <div className="fg-section-heading">
        <div><h2>{t('dashboard.weather.byArea')}</h2><p>{t('dashboard.weather.byAreaSubtitle')}</p></div>
        <span className="fg-observed-pill"><span />{t('dashboard.weather.currentObservation')}</span>
      </div>
      {zones === null && !error
        ? <div className="fg-weather-area-grid">{[1, 2, 3].map((item) => <Skeleton key={item} variant="block" style={{ height: 190 }} />)}</div>
        : error
          ? <Card className="fg-weather-empty"><CloudSun size={25} /><strong>{t('errors.loadFailed')}</strong></Card>
          : observations.length
          ? <div className="fg-weather-area-grid">{observations.map((zone) => <Card className="fg-weather-area-card" key={zone.id}>
            <div className="fg-weather-area-title">
              <span className="fg-weather-area-icon"><CloudSun size={20} /></span>
              <span><strong>{zone.name}</strong><small>{formatObservation(zone.weather.observedAt) || t('dashboard.weather.timeUnavailable')}</small></span>
            </div>
            <div className="fg-weather-reading-row">
              <div><Thermometer size={17} /><span><strong>{zone.weather.temp}°C</strong><small>{t('dashboard.weather.temperature')}</small></span></div>
              <div><Droplets size={17} /><span><strong>{zone.weather.humidity}%</strong><small>{t('dashboard.weather.humidity')}</small></span></div>
            </div>
            <div className="fg-weather-risk">
              <span>{t('dashboard.areaRisk')}</span><RiskBadge level={zone.riskLevel} />
            </div>
          </Card>)}</div>
          : <Card className="fg-weather-empty">
            <CloudSun size={25} />
            <strong>{t('dashboard.weather.unavailableTitle')}</strong>
            <p>{t('dashboard.weather.unavailable')}</p>
          </Card>}
    </section>

    <Card className="fg-weather-context">
      <span className="fg-weather-context-icon"><Droplets size={20} /></span>
      <div><h2>{t('dashboard.weather.contextTitle')}</h2><p>{t('dashboard.weather.contextMessage')}</p></div>
    </Card>
  </main>;
}

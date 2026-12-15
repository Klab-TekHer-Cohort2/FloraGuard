import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Bell,
  CheckCircle2,
  CloudSun,
  FileImage,
  MapPinned,
  ShieldAlert,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { PROBLEM_TRANSLATION_KEYS } from '../../config.js';
import { getAreaRisk, getReportImage, getReports } from '../../api.js';
import { useAlerts } from '../../context/AlertContext.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useTranslation } from '../../i18n/useTranslation.js';
import Card from '../../components/Card.jsx';
import RiskBadge from '../../components/RiskBadge.jsx';
import Skeleton from '../../components/Skeleton.jsx';
import Alert from '../../components/Alert.jsx';
import Button from '../../components/Button.jsx';

const riskColors = {
  Low: 'var(--risk-low)',
  Medium: 'var(--risk-medium)',
  High: 'var(--risk-high)',
  Unknown: 'var(--color-text-muted)',
};

function formatDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString();
}

function ProtectedReportImage({ report }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    let active = true;
    let objectUrl = '';
    if (report.imageAvailable) {
      getReportImage(report.id)
        .then((blob) => {
          if (active) {
            objectUrl = URL.createObjectURL(blob);
            setSrc(objectUrl);
          }
        })
        .catch((error) => console.error('[Overview] Could not load protected report image', error));
    }
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [report.id, report.imageAvailable]);
  return src
    ? <img className="fg-report-thumb" src={src} alt="" loading="lazy" />
    : <span className="fg-report-thumb is-empty" aria-hidden="true"><FileImage size={19} /></span>;
}

export default function Overview() {
  const { t } = useTranslation();
  const { user, loading: authLoading } = useAuth();
  const { unreadCount, loadError: alertsError, refreshAlerts } = useAlerts();
  const [reports, setReports] = useState(null);
  const [zones, setZones] = useState(null);
  const [reportsError, setReportsError] = useState(false);
  const [riskError, setRiskError] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    if (!authLoading && (user?.role === 'admin' || user?.role === 'reviewer')) {
      getReports().then((items) => {
        if (active) {
          setReports(items);
          setReportsError(false);
        }
      }).catch((error) => {
        console.error('[Overview] Could not load reports', error);
        if (active) setReportsError(true);
      });
    } else if (!authLoading) {
      setReports([]);
      setReportsError(false);
    }
    getAreaRisk().then((items) => {
      if (active) {
        setZones(items);
        setRiskError(false);
      }
    }).catch((error) => {
      console.error('[Overview] Could not load area risk', error);
      if (active) setRiskError(true);
    });
    return () => { active = false; };
  }, [loadAttempt, user, authLoading]);

  const reportItems = useMemo(() => reports || [], [reports]);
  const zoneItems = zones || [];
  const highOrMediumZones = zoneItems.filter((zone) =>
    ['High', 'Medium'].includes(zone.riskLevel)
  );
  const reviewStatusAvailable = reportItems.every((report) => report.status !== 'unavailable');
  const confirmedCount = reviewStatusAvailable
    ? reportItems.filter((report) => report.status === 'confirmed').length
    : null;
  const hasSampleData = reportItems.some((report) => report.isSample)
    || zoneItems.some((zone) => zone.containsSampleData);

  const stats = [
    { Icon: FileImage, label: t('dashboard.overview.totalReports'), value: reports?.length, loading: reports === null },
    { Icon: CheckCircle2, label: t('dashboard.overview.confirmedCases'), value: reports === null ? null : confirmedCount, loading: reports === null },
    { Icon: MapPinned, label: t('dashboard.overview.areasAtRisk'), value: zones === null ? null : highOrMediumZones.length, loading: zones === null },
    { Icon: Bell, label: t('dashboard.overview.unreadAlerts'), value: alertsError ? null : unreadCount, loading: false },
  ];

  const dailyData = useMemo(() => Array.from({ length: 14 }, (_, index) => {
    const date = new Date();
    date.setDate(date.getDate() - (13 - index));
    const key = date.toISOString().slice(0, 10);
    const dayReports = reportItems.filter(
      (report) => typeof report.date === 'string' && report.date.slice(0, 10) === key
    );
    return {
      day: date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
      Low: dayReports.filter((report) => report.severity === 'Low').length,
      Medium: dayReports.filter((report) => report.severity === 'Medium').length,
      High: dayReports.filter((report) => report.severity === 'High').length,
      Unknown: dayReports.filter((report) => report.severity === 'Unknown').length,
    };
  }), [reportItems]);

  const riskSummary = ['Low', 'Medium', 'High', 'Unknown'].map((level) => ({
    name: t(`common.riskLevel.${level.toLowerCase()}`),
    value: zoneItems.filter((zone) => zone.riskLevel === level).length,
    fill: riskColors[level],
  })).filter((item) => item.value > 0);
  const recent = [...reportItems]
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .slice(0, 5);
  const weatherAreas = zoneItems.filter((zone) => zone.weather);
  const loadError = reportsError || riskError || alertsError;

  return <main className="fg-page fg-dashboard-content fg-overview">
    <header className="fg-page-heading fg-overview-heading">
      <div>
        <span className="fg-eyebrow"><MapPinned size={15} />{t('dashboard.overview.workspace')}</span>
        <h1>{t('dashboard.overview.title')}</h1>
        <p>{t('dashboard.overview.subtitle')}</p>
      </div>
      <div className="fg-page-actions">
        <Link className="fg-button-link is-secondary" to="/dashboard/reports">{t('nav.myReports')}</Link>
        <Link className="fg-button-link is-primary" to="/dashboard/check">{t('nav.checkRose')}<ArrowRight size={17} /></Link>
      </div>
    </header>

    {hasSampleData && <div className="fg-demo-notice" role="note">{t('app.demoData')}</div>}
    {!authLoading && !user && <Alert variant="warning" title={t('auth.signIn')}>
      <Link to="/dashboard/reports">{t('dashboard.reports.reviewLoginNotice')}</Link>
    </Alert>}
    {loadError && <Alert variant="error" title={t('errors.loadFailed')}>
      <Button size="sm" onClick={() => {
        setReportsError(false);
        setRiskError(false);
        setLoadAttempt((attempt) => attempt + 1);
        refreshAlerts();
      }}>{t('common.retry')}</Button>
    </Alert>}

    <section className="fg-stat-grid" aria-label={t('dashboard.overview.stats')}>
      {stats.map(({ Icon, label, value, loading }) => <Card key={label} className="fg-stat-card">
        <div className="fg-stat-top"><span className="fg-stat-icon"><Icon size={19} /></span><span className="fg-stat-label">{label}</span></div>
        <strong className="fg-stat-value">{loading && !loadError ? <Skeleton style={{ width: 52, height: 34 }} /> : value ?? '—'}</strong>
        <span className="fg-stat-footnote">{t('dashboard.overview.liveData')}</span>
      </Card>)}
    </section>

    <section className="fg-overview-panels">
      <Card className="fg-panel fg-chart-panel">
        <div className="fg-panel-heading">
          <div><h2>{t('dashboard.overview.reportsByDay')}</h2><p>{t('dashboard.overview.reportsByDaySubtitle')}</p></div>
          <span className="fg-panel-icon"><FileImage size={18} /></span>
        </div>
        {reports === null && !reportsError
          ? <Skeleton variant="block" style={{ height: 260 }} />
          : reportsError
            ? <p className="fg-empty-copy">{t('errors.loadFailed')}</p>
            : <div className="fg-chart">
            <ResponsiveContainer>
              <BarChart data={dailyData} margin={{ top: 10, right: 4, left: -18, bottom: 0 }}>
                <CartesianGrid stroke="var(--color-border)" vertical={false} />
                <XAxis dataKey="day" tickLine={false} axisLine={false} />
                <YAxis allowDecimals={false} tickLine={false} axisLine={false} />
                <Tooltip />
                <Legend />
                <Bar dataKey="Low" fill={riskColors.Low} radius={[4, 4, 0, 0]} />
                <Bar dataKey="Medium" fill={riskColors.Medium} radius={[4, 4, 0, 0]} />
                <Bar dataKey="High" fill={riskColors.High} radius={[4, 4, 0, 0]} />
                <Bar dataKey="Unknown" fill={riskColors.Unknown} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>}
      </Card>

      <Card className="fg-panel fg-risk-panel">
        <div className="fg-panel-heading">
          <div><h2>{t('dashboard.overview.riskOverview')}</h2><p>{t('dashboard.overview.riskOverviewSubtitle')}</p></div>
          <span className="fg-panel-icon"><ShieldAlert size={18} /></span>
        </div>
        {zones === null && !riskError
          ? <Skeleton variant="block" style={{ height: 250 }} />
          : riskError
            ? <p className="fg-empty-copy">{t('errors.loadFailed')}</p>
            : riskSummary.length
            ? <div className="fg-risk-chart">
              <ResponsiveContainer>
                <PieChart>
                  <Pie data={riskSummary} dataKey="value" nameKey="name" innerRadius="60%" outerRadius="84%" paddingAngle={3}>
                    {riskSummary.map((item) => <Cell key={item.name} fill={item.fill} />)}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
              <div className="fg-risk-counts">
                {['Low', 'Medium', 'High'].map((level) => <div key={level}>
                  <span className={`fg-risk-dot ${level.toLowerCase()}`} />
                  <span>{t(`common.riskLevel.${level.toLowerCase()}`)}</span>
                  <strong>{zoneItems.filter((zone) => zone.riskLevel === level).length}</strong>
                </div>)}
              </div>
            </div>
            : <p className="fg-empty-copy">{t('dashboard.overview.noAreaData')}</p>}
        <Link className="fg-panel-link" to="/dashboard/map">{t('dashboard.overview.openMap')}<ArrowRight size={16} /></Link>
      </Card>
    </section>

    <section className="fg-overview-bottom">
      <Card className="fg-panel fg-activity-panel">
        <div className="fg-panel-heading">
          <div><h2>{t('dashboard.overview.recentActivity')}</h2><p>{t('dashboard.overview.recentActivitySubtitle')}</p></div>
          <Link className="fg-panel-link" to="/dashboard/reports">{t('dashboard.overview.viewAll')}<ArrowRight size={16} /></Link>
        </div>
        {reports === null && !reportsError
          ? <Skeleton variant="block" style={{ height: 240 }} />
          : reportsError
            ? <p className="fg-empty-copy">{t('errors.loadFailed')}</p>
            : recent.length
            ? <div className="fg-activity-list">{recent.map((report) => {
              const confirmed = report.status === 'confirmed';
              return <article className="fg-activity-item" key={report.id}>
                <ProtectedReportImage report={report} />
                <div className="fg-activity-main">
                  <strong>{confirmed
                    ? t(PROBLEM_TRANSLATION_KEYS[report.problem] || 'common.unknown')
                    : t(report.status === 'pending' ? 'dashboard.reportAwaitingReview' : 'dashboard.reportUnconfirmed')}</strong>
                  <span>{report.zone || t('common.unknown')}<span aria-hidden="true"> · </span>{formatDate(report.date)}</span>
                </div>
                <div className="fg-activity-metrics">
                  <span className="fg-metric-label">{t('common.severity')}</span>
                  <RiskBadge level={report.severity} category="severity" />
                </div>
                <div className="fg-activity-metrics">
                  <span className="fg-metric-label">{t('dashboard.areaRisk')}</span>
                  <RiskBadge level={report.riskLevel} />
                </div>
              </article>;
            })}</div>
            : <div className="fg-empty-copy">{t('dashboard.overview.noRecentReports')}</div>}
      </Card>

      <Card className="fg-panel fg-weather-panel">
        <div className="fg-panel-heading">
          <div><h2>{t('dashboard.overview.weatherTitle')}</h2><p>{t('dashboard.overview.weatherSubtitle')}</p></div>
          <span className="fg-panel-icon"><CloudSun size={18} /></span>
        </div>
        {zones === null && !riskError
          ? <Skeleton variant="block" style={{ height: 150 }} />
          : riskError
            ? <p className="fg-empty-copy">{t('errors.loadFailed')}</p>
            : weatherAreas.length
            ? <div className="fg-weather-summary">
              {weatherAreas.slice(0, 3).map((zone) => <div className="fg-weather-row" key={zone.id}>
                <span><strong>{zone.name}</strong><small>{zone.weather.observedAt ? formatDate(zone.weather.observedAt) : t('dashboard.weather.currentObservation')}</small></span>
                <strong>{zone.weather.temp}°C</strong>
                <span>{zone.weather.humidity}%<small>{t('dashboard.weather.humidity')}</small></span>
              </div>)}
            </div>
            : <p className="fg-empty-copy">{t('dashboard.weather.unavailable')}</p>}
        <Link className="fg-panel-link" to="/dashboard/weather">{t('dashboard.overview.weatherDetails')}<ArrowRight size={16} /></Link>
      </Card>
    </section>
  </main>;
}

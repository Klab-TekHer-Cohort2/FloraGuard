import { useEffect, useMemo, useState } from 'react';
import { FileImage, Search, SlidersHorizontal } from 'lucide-react';
import { getReports } from '../../api.js';
import { PROBLEMS, PROBLEM_TRANSLATION_KEYS } from '../../config.js';
import { useTranslation } from '../../i18n/useTranslation.js';
import Button from '../../components/Button.jsx';
import Card from '../../components/Card.jsx';
import RiskBadge from '../../components/RiskBadge.jsx';
import EmptyState from '../../components/EmptyState.jsx';
import Skeleton from '../../components/Skeleton.jsx';
import Alert from '../../components/Alert.jsx';

const PAGE_SIZE = 10;
const severityRank = { Unknown: 0, Low: 1, Medium: 2, High: 3 };

function formatDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString();
}

function PhotoThumb({ report }) {
  return <span className="fg-report-thumb">
    {report.imageAvailable && report.imageUrl
      ? <img src={report.imageUrl} alt="" loading="lazy" onError={(event) => { event.currentTarget.hidden = true; }} />
      : <FileImage size={18} aria-hidden="true" />}
  </span>;
}

export default function Reports() {
  const { t } = useTranslation();
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [search, setSearch] = useState('');
  const [problem, setProblem] = useState('');
  const [severity, setSeverity] = useState('');
  const [risk, setRisk] = useState('');
  const [zone, setZone] = useState('');
  const [status, setStatus] = useState('');
  const [sort, setSort] = useState({ key: 'date', direction: 'desc' });
  const [page, setPage] = useState(1);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(false);
    getReports().then((data) => {
      if (active) setReports(data);
    }).catch((error) => {
      console.error('[Reports] Could not load reports', error);
      if (active) setLoadError(true);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [loadAttempt]);

  const confirmedProblems = useMemo(() => [...new Set(
    reports
      .filter((report) => report.status === 'confirmed')
      .map((report) => report.problem)
      .filter((value) => PROBLEMS.includes(value))
  )], [reports]);
  const filtered = useMemo(() => reports.filter((report) => {
    const confirmedLabel = report.status === 'confirmed'
      ? t(PROBLEM_TRANSLATION_KEYS[report.problem] || 'common.unknown')
      : '';
    const searchText = `${report.zone || ''} ${report.status || ''} ${confirmedLabel}`.toLowerCase();
    return (!search || searchText.includes(search.toLowerCase()))
      && (!problem || (report.status === 'confirmed' && report.problem === problem))
      && (!severity || report.severity === severity)
      && (!risk || report.riskLevel === risk)
      && (!zone || report.zone === zone)
      && (!status || report.status === status);
  }).sort((first, second) => {
    const left = sort.key === 'severity'
      ? severityRank[first.severity]
      : sort.key === 'confidence'
        ? first.confidence ?? -1
        : sort.key === 'risk'
          ? severityRank[first.riskLevel]
          : sort.key === 'zone'
            ? first.zone || ''
            : new Date(first.date).getTime();
    const right = sort.key === 'severity'
      ? severityRank[second.severity]
      : sort.key === 'confidence'
        ? second.confidence ?? -1
        : sort.key === 'risk'
          ? severityRank[second.riskLevel]
          : sort.key === 'zone'
            ? second.zone || ''
            : new Date(second.date).getTime();
    return (left > right ? 1 : left < right ? -1 : 0) * (sort.direction === 'asc' ? 1 : -1);
  }), [reports, search, problem, severity, risk, zone, status, sort, t]);
  useEffect(() => setPage(1), [search, problem, severity, risk, zone, status, sort]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const pageItems = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const zones = [...new Set(reports.map((report) => report.zone).filter(Boolean))].sort();
  const hasSampleData = reports.some((report) => report.isSample);
  const clear = () => {
    setSearch('');
    setProblem('');
    setSeverity('');
    setRisk('');
    setZone('');
    setStatus('');
  };
  const toggleSort = (key) => setSort((current) => ({
    key,
    direction: current.key === key && current.direction === 'asc' ? 'desc' : 'asc',
  }));
  const sortHeader = (key, label) => <button type="button" className="fg-table-sort" onClick={() => toggleSort(key)}>
    {t(label)}{sort.key === key && <span aria-hidden="true">{sort.direction === 'asc' ? '↑' : '↓'}</span>}
  </button>;
  const reportLabel = (report) => report.status === 'confirmed'
    ? t(PROBLEM_TRANSLATION_KEYS[report.problem] || 'common.unknown')
    : report.status === 'pending'
      ? t('dashboard.reportAwaitingReview')
      : t('dashboard.reportUnconfirmed');
  const statusLabel = (report) => report.status === 'confirmed'
    ? t('dashboard.reportConfirmed')
    : report.status === 'dismissed'
      ? t('dashboard.reportDismissed')
      : report.status === 'pending'
        ? t('dashboard.reportPending')
        : t('dashboard.reportStatusUnavailable');

  return <main className="fg-page fg-dashboard-content fg-reports-page">
    <header className="fg-page-heading">
      <div>
        <span className="fg-eyebrow"><FileImage size={15} />{t('dashboard.reports.workspace')}</span>
        <h1>{t('dashboard.reports.title')}</h1>
        <p>{t('dashboard.reports.subtitle')}</p>
      </div>
      <div className="fg-reports-total"><strong>{loading || loadError ? '—' : reports.length}</strong><span>{t('dashboard.reports.totalCount')}</span><small>{t('dashboard.reports.countLimit')}</small></div>
    </header>

    {hasSampleData && <div className="fg-demo-notice" role="note">{t('app.demoData')}</div>}
    <div className="fg-readonly-note" role="note">{t('dashboard.reports.reviewReadOnly')}</div>
    {loadError && <Alert variant="error" title={t('errors.loadFailed')}>
      <Button size="sm" onClick={() => setLoadAttempt((attempt) => attempt + 1)}>{t('common.retry')}</Button>
    </Alert>}

    <Card className="fg-filter-panel">
      <div className="fg-filter-heading"><SlidersHorizontal size={18} /><strong>{t('dashboard.reports.filters')}</strong></div>
      <div className="fg-filter-row">
        <label className="fg-search-field">
          <Search size={17} aria-hidden="true" />
          <input aria-label={t('dashboard.reports.search')} placeholder={t('dashboard.reports.search')} value={search} onChange={(event) => setSearch(event.target.value)} />
        </label>
        <select aria-label={t('dashboard.reports.filterProblem')} value={problem} onChange={(event) => setProblem(event.target.value)}>
          <option value="">{t('dashboard.reports.filterProblem')}: {t('common.all')}</option>
          {confirmedProblems.map((value) => <option key={value} value={value}>{t(PROBLEM_TRANSLATION_KEYS[value])}</option>)}
        </select>
        <select aria-label={t('dashboard.reports.filterSeverity')} value={severity} onChange={(event) => setSeverity(event.target.value)}>
          <option value="">{t('dashboard.reports.filterSeverity')}: {t('common.all')}</option>
          {['Unknown', 'Low', 'Medium', 'High'].map((value) => <option key={value} value={value}>{t(`common.severityLevel.${value.toLowerCase()}`)}</option>)}
        </select>
        <select aria-label={t('dashboard.reports.filterRisk')} value={risk} onChange={(event) => setRisk(event.target.value)}>
          <option value="">{t('dashboard.areaRisk')}: {t('common.all')}</option>
          {['Low', 'Medium', 'High'].map((value) => <option key={value} value={value}>{t(`common.riskLevel.${value.toLowerCase()}`)}</option>)}
        </select>
        <select aria-label={t('dashboard.reports.filterZone')} value={zone} onChange={(event) => setZone(event.target.value)}>
          <option value="">{t('dashboard.reports.filterZone')}: {t('common.all')}</option>
          {zones.map((value) => <option key={value} value={value}>{value}</option>)}
        </select>
        <select aria-label={t('dashboard.reports.filterStatus')} value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="">{t('dashboard.reports.filterStatus')}: {t('common.all')}</option>
          {['unavailable', 'pending', 'confirmed', 'dismissed'].map((value) => <option key={value} value={value}>{statusLabel({ status: value })}</option>)}
        </select>
        <Button variant="ghost" size="sm" onClick={clear}>{t('common.clearFilters')}</Button>
      </div>
    </Card>

    {loading
      ? <div className="fg-report-skeletons">{[1, 2, 3].map((item) => <Skeleton key={item} variant="block" style={{ height: 96 }} />)}</div>
      : loadError
        ? null
        : filtered.length
          ? <>
            <div className="fg-table-wrap">
              <table className="fg-table fg-reports-table">
                <thead><tr>
                  <th>{t('dashboard.reports.columnReport')}</th>
                  <th>{sortHeader('severity', 'common.severity')}</th>
                  <th>{sortHeader('risk', 'dashboard.areaRisk')}</th>
                  <th>{sortHeader('zone', 'common.zone')}</th>
                  <th>{sortHeader('confidence', 'common.confidence')}</th>
                  <th>{sortHeader('date', 'common.date')}</th>
                  <th>{t('common.status')}</th>
                </tr></thead>
                <tbody>{pageItems.map((report) => <tr key={report.id}>
                  <td><div className="fg-report-cell"><PhotoThumb report={report} /><span><strong>{reportLabel(report)}</strong><small>#{report.id}</small></span></div></td>
                  <td><RiskBadge level={report.severity} category="severity" /></td>
                  <td><RiskBadge level={report.riskLevel} /></td>
                  <td>{report.zone || t('common.unknown')}</td>
                  <td>{report.confidence == null ? '—' : `${report.confidence}%`}</td>
                  <td>{formatDate(report.date)}</td>
                  <td><span className={`fg-status-pill is-${report.status}`}>{statusLabel(report)}</span></td>
                </tr>)}</tbody>
              </table>
            </div>
            <div className="fg-report-cards">
              {pageItems.map((report) => <Card className="fg-report-card" key={report.id}>
                <div className="fg-report-card-heading"><div className="fg-report-cell"><PhotoThumb report={report} /><span><strong>{reportLabel(report)}</strong><small>#{report.id} · {formatDate(report.date)}</small></span></div><span className={`fg-status-pill is-${report.status}`}>{statusLabel(report)}</span></div>
                <div className="fg-report-card-meta"><span>{t('common.zone')}<strong>{report.zone || t('common.unknown')}</strong></span><span>{t('common.severity')}<RiskBadge level={report.severity} category="severity" /></span><span>{t('dashboard.areaRisk')}<RiskBadge level={report.riskLevel} /></span><span>{t('common.confidence')}<strong>{report.confidence == null ? '—' : `${report.confidence}%`}</strong></span></div>
              </Card>)}
            </div>
            <div className="fg-pagination">
              <Button variant="secondary" size="sm" disabled={page <= 1} aria-label={t('dashboard.reports.paginationPrev')} onClick={() => setPage((current) => Math.max(1, current - 1))}>‹</Button>
              <span>{t('dashboard.reports.pagination', { page, total: totalPages })}</span>
              <Button variant="secondary" size="sm" disabled={page >= totalPages} aria-label={t('dashboard.reports.paginationNext')} onClick={() => setPage((current) => Math.min(totalPages, current + 1))}>›</Button>
            </div>
          </>
          : <EmptyState title={t('dashboard.reports.empty')} message={t('dashboard.reports.emptyMessage')} />}
  </main>;
}

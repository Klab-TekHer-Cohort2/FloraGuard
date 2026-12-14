import { readFileSync } from 'fs';
const en = JSON.parse(readFileSync('src/i18n/en.json', 'utf8'));
function resolve(obj, k) { return k.split('.').reduce((a,p)=>a?.[p], obj); }
const keys = [
  'dashboard.overview.workspace','dashboard.overview.title','dashboard.overview.subtitle',
  'dashboard.overview.totalReports','dashboard.overview.confirmedCases','dashboard.overview.areasAtRisk',
  'dashboard.overview.unreadAlerts','dashboard.overview.liveData','dashboard.overview.stats',
  'dashboard.overview.reportsByDay','dashboard.overview.reportsByDaySubtitle',
  'dashboard.overview.riskOverview','dashboard.overview.riskOverviewSubtitle',
  'dashboard.overview.noAreaData','dashboard.overview.openMap',
  'dashboard.overview.recentActivity','dashboard.overview.recentActivitySubtitle',
  'dashboard.overview.viewAll','dashboard.overview.noRecentReports',
  'dashboard.overview.weatherTitle','dashboard.overview.weatherSubtitle','dashboard.overview.weatherDetails',
  'dashboard.overview.highRiskZones','dashboard.overview.loadingKPIs','dashboard.overview.loadingChart',
  'dashboard.reportAwaitingReview','dashboard.reportUnconfirmed','dashboard.areaRisk',
  'common.severity','common.riskLevel.low','common.riskLevel.high','common.riskLevel.medium',
  'errors.loadFailed','common.retry','common.unknown','common.optional',
  'dashboard.weather.unavailable','dashboard.weather.currentObservation','dashboard.weather.humidity',
  'aria.mainNav','aria.closeMenu','header.roleManagerShort','dashboard.sidebarCaption',
  'aria.collapseNavigation','aria.expandNavigation','aria.unreadBadge',
  'nav.overview','nav.checkRose','nav.recovery','nav.myReports','nav.map',
  'nav.earlyWarnings','nav.weather','nav.profileSettings',
];
const missing = keys.filter(k => resolve(en,k) === undefined || resolve(en,k) === null);
if (missing.length) {
  console.log('MISSING:', JSON.stringify(missing, null, 2));
  process.exit(1);
} else {
  console.log('ALL KEYS PRESENT');
}

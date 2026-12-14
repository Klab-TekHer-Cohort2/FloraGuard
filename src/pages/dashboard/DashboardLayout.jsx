import { useEffect, useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import {
  Bell,
  Camera,
  ChevronLeft,
  ChevronRight,
  CloudSun,
  FileText,
  LayoutDashboard,
  Leaf,
  Map,
  Settings,
  Sprout,
  BookOpen,
} from 'lucide-react';
import Header from '../../components/Header.jsx';
import { Brand } from '../../components/Header.jsx';
import { useAlerts } from '../../context/AlertContext.jsx';
import { useTranslation } from '../../i18n/useTranslation.js';

const links = [
  ['/dashboard', 'nav.overview', LayoutDashboard, true],
  ['/dashboard/check', 'nav.checkRose', Camera],
  ['/dashboard/recovery', 'nav.recovery', Sprout],
  ['/dashboard/diseases', 'nav.diseaseLibrary', BookOpen],
  ['/dashboard/reports', 'nav.myReports', FileText],
  ['/dashboard/map', 'nav.map', Map],
  ['/dashboard/channels', 'Channels (USSD/IVR)', Leaf],
  ['/dashboard/alerts', 'nav.earlyWarnings', Bell],
  ['/dashboard/weather', 'nav.weather', CloudSun],
  ['/dashboard/settings', 'nav.profileSettings', Settings],
];

export default function DashboardLayout() {
  const { t } = useTranslation();
  const { unreadCount } = useAlerts();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  useEffect(() => {
    if (!mobileOpen) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [mobileOpen]);
  const renderLinks = () => <nav className="fg-sidebar-links" aria-label={t('aria.mainNav')}>
    {links.map(([href, key, Icon, end]) => <NavLink
      key={href}
      to={href}
      end={end}
      aria-label={t(key)}
      title={collapsed ? t(key) : undefined}
      onClick={() => setMobileOpen(false)}
      className={({ isActive }) => isActive ? 'active' : ''}
    >
      <Icon aria-hidden="true" size={19} />
      <span>{t(key)}</span>
      {key === 'nav.earlyWarnings' && unreadCount > 0 && <span className="fg-sidebar-count" aria-label={t('aria.unreadBadge', { n: unreadCount })}>{unreadCount}</span>}
    </NavLink>)}
  </nav>;
  return <div className={`fg-dashboard-shell${collapsed ? ' is-collapsed' : ''}`}>
    {mobileOpen && <button
      type="button"
      className="fg-sidebar-scrim"
      aria-label={t('aria.closeMenu')}
      onClick={() => setMobileOpen(false)}
    />}
    <aside className={`fg-sidebar${mobileOpen ? ' is-open' : ''}`} aria-label={t('aria.mainNav')}>
      <div className="fg-sidebar-brand-row">
        <Brand />
        <button
          type="button"
          className="fg-sidebar-collapse"
          onClick={() => setCollapsed((value) => !value)}
          aria-label={t(collapsed ? 'aria.expandNavigation' : 'aria.collapseNavigation')}
          aria-expanded={!collapsed}
          title={t(collapsed ? 'aria.expandNavigation' : 'aria.collapseNavigation')}
        >{collapsed ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}</button>
      </div>
      {renderLinks()}
      <div className="fg-sidebar-footer">
        <span className="fg-sidebar-role-mark"><Leaf size={17} /></span>
        <span><strong>{t('header.roleManagerShort')}</strong><small>{t('dashboard.sidebarCaption')}</small></span>
      </div>
    </aside>
    <div className="fg-dashboard-main">
      <Header
        onMenuClick={() => setMobileOpen((value) => !value)}
        menuOpen={mobileOpen}
        showBrand={false}
      />
      <div className="fg-dashboard-outlet" id="main-content"><Outlet /></div>
    </div>
  </div>;
}

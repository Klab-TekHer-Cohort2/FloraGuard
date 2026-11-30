import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, Globe2, Moon, ShieldCheck, UserRound } from 'lucide-react';
import { useRole } from '../../context/RoleContext.jsx';
import { useTheme } from '../../context/ThemeContext.jsx';
import { useTranslation } from '../../i18n/useTranslation.js';
import Button from '../../components/Button.jsx';
import Card from '../../components/Card.jsx';
import Modal from '../../components/Modal.jsx';

export default function Settings() {
  const { t, lang, setLang } = useTranslation();
  const { theme, toggleTheme } = useTheme();
  const { role, setRole } = useRole();
  const navigate = useNavigate();
  const [confirm, setConfirm] = useState(false);
  const switchTheme = (next) => { if (next !== theme) toggleTheme(); };
  const toggle = (label, options, value, onChange) => <div className="fg-setting-options" role="group" aria-label={label}>
    {options.map(([code, title]) => <Button key={code} variant={value === code ? 'primary' : 'secondary'} aria-pressed={value === code} onClick={() => onChange(code)}>{title}</Button>)}
  </div>;

  return <main className="fg-page fg-dashboard-content fg-settings-page">
    <header className="fg-page-heading">
      <div>
        <span className="fg-eyebrow"><ShieldCheck size={15} />{t('dashboard.settings.workspace')}</span>
        <h1>{t('dashboard.settings.title')}</h1>
        <p>{t('dashboard.settings.subtitle')}</p>
      </div>
    </header>

    <section className="fg-settings-grid">
      <Card className="fg-setting-card fg-profile-card">
        <span className="fg-setting-icon"><UserRound size={20} /></span>
        <div className="fg-setting-copy">
          <h2>{t('dashboard.settings.profile')}</h2>
          <p>{role === 'grower' ? t('dashboard.settings.roleGrowerLabel') : t('dashboard.settings.roleManagerLabel')}</p>
          <small>{t('dashboard.settings.profileDemoNote')}</small>
        </div>
        <Button variant="secondary" onClick={() => setConfirm(true)}>{t('dashboard.settings.switchRole')}</Button>
      </Card>

      <Card className="fg-setting-card">
        <span className="fg-setting-icon"><Globe2 size={20} /></span>
        <div className="fg-setting-copy"><h2>{t('dashboard.settings.language')}</h2><p>{t('dashboard.settings.languageDescription')}</p></div>
        {toggle(t('dashboard.settings.language'), [['en', t('dashboard.settings.languageEN')], ['rw', t('dashboard.settings.languageRW')]], lang, setLang)}
      </Card>

      <Card className="fg-setting-card">
        <span className="fg-setting-icon"><Moon size={20} /></span>
        <div className="fg-setting-copy"><h2>{t('dashboard.settings.theme')}</h2><p>{t('dashboard.settings.themeDescription')}</p></div>
        {toggle(t('dashboard.settings.theme'), [['light', t('dashboard.settings.themeLight')], ['dark', t('dashboard.settings.themeDark')]], theme, switchTheme)}
      </Card>

      <Card className="fg-setting-card">
        <span className="fg-setting-icon"><Bell size={20} /></span>
        <div className="fg-setting-copy"><h2>{t('dashboard.settings.notifications')}</h2><p>{t('dashboard.settings.notificationsNote')}</p></div>
        <Link className="fg-text-link" to="/dashboard/alerts">{t('dashboard.settings.openAlerts')}</Link>
      </Card>

      <Card className="fg-setting-card">
        <span className="fg-setting-icon"><ShieldCheck size={20} /></span>
        <div className="fg-setting-copy"><h2>{t('dashboard.settings.about')}</h2><p>{t('app.tagline')}</p></div>
        <Link className="fg-text-link" to="/about">{t('dashboard.settings.aboutLink')}</Link>
      </Card>
    </section>

    <Modal isOpen={confirm} onClose={() => setConfirm(false)} title={t('dashboard.settings.switchRole')}>
      <p>{t('dashboard.settings.switchRoleConfirm')}</p>
      <div className="fg-modal-actions">
        <Button variant="ghost" onClick={() => setConfirm(false)}>{t('common.cancel')}</Button>
        <Button onClick={() => { setRole(null); navigate('/'); }}>{t('common.confirm')}</Button>
      </div>
    </Modal>
  </main>;
}

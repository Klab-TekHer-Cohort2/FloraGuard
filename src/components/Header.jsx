import { Link, useNavigate } from 'react-router-dom';
import { Leaf, Menu, Moon, Sun } from 'lucide-react';
import { useTheme } from '../context/ThemeContext.jsx';
import { useRole } from '../context/RoleContext.jsx';
import { useTranslation } from '../i18n/useTranslation.js';

export function Brand({ light = false, className = '' }) {
  return <Link to="/" aria-label="FloraGuard home" className={`fg-brand ${light ? 'is-light' : ''} ${className}`}>
    <span className="fg-brand-mark" aria-hidden="true"><Leaf size={21} /></span>
    FloraGuard
  </Link>;
}

export default function Header({ onMenuClick, menuOpen = false, showBrand = true }) {
  const { theme, toggleTheme } = useTheme();
  const { role, setRole } = useRole();
  const { t, lang, setLang } = useTranslation();
  const navigate = useNavigate();
  return (
    <header className={`fg-header${onMenuClick ? ' fg-header-dashboard' : ''}`}>
      {onMenuClick && <button
        type="button"
        className="fg-header-menu"
        onClick={onMenuClick}
        aria-label={t(menuOpen ? 'aria.closeMenu' : 'aria.openMenu')}
        aria-expanded={menuOpen}
      ><Menu size={21} /></button>}
      {showBrand && <Brand />}
      <div className="fg-header-actions">
        <div role="group" aria-label={t('header.languageSwitcher')} className="fg-language-switch">
          {['en', 'rw'].map((code) => <button key={code} type="button" onClick={() => setLang(code)} aria-pressed={lang === code} className={lang === code ? 'is-active' : ''}>{code.toUpperCase()}</button>)}
        </div>
        <button type="button" onClick={toggleTheme} aria-label={t('header.themeSwitcher')} className="fg-icon-button">{theme === 'dark' ? <Sun size={19} /> : <Moon size={19} />}</button>
        {role && <button type="button" onClick={() => { setRole(null); navigate('/'); }} className="fg-role-switch">{t('nav.switchRole')}</button>}
      </div>
    </header>
  );
}

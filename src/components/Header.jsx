import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Leaf, Menu, Moon, Sun } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import { useRole } from '../context/RoleContext.jsx';
import { useTranslation } from '../i18n/useTranslation.js';
import { useToast } from './ToastProvider.jsx';

export function Brand({ light = false, className = '' }) {
  return <Link to="/" aria-label="FloraGuard home" className={`fg-brand ${light ? 'is-light' : ''} ${className}`}>
    <span className="fg-brand-mark" aria-hidden="true"><Leaf size={21} /></span>
    FloraGuard
  </Link>;
}

export default function Header({ onMenuClick, menuOpen = false, showBrand = true }) {
  const { theme, toggleTheme } = useTheme();
  const { role, setRole } = useRole();
  const { user, logout } = useAuth();
  const { t, lang, setLang } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();
  const [loggingOut, setLoggingOut] = useState(false);
  const signOut = async () => {
    setLoggingOut(true);
    try {
      await logout();
      toast(t('auth.signedOut'), 'success');
    } catch (error) {
      console.error('[Header] Could not close the reviewer session', error);
      toast(t('auth.signOutFailed'), 'error');
    } finally {
      setLoggingOut(false);
      navigate('/');
    }
  };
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
        {user && <button type="button" onClick={signOut} disabled={loggingOut} className="fg-role-switch">
          {loggingOut ? t('auth.signingOut') : t('auth.signOut')} · {user.username}
        </button>}
        {role && <button type="button" onClick={() => { setRole(null); navigate('/'); }} className="fg-role-switch">{t('nav.switchRole')}</button>}
      </div>
    </header>
  );
}

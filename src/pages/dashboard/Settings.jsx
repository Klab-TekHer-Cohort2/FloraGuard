import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, Globe2, Moon, ShieldCheck, UserRound } from 'lucide-react';
import { createReviewer, getReviewers, setReviewerActive } from '../../api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useRole } from '../../context/RoleContext.jsx';
import { useTheme } from '../../context/ThemeContext.jsx';
import { useTranslation } from '../../i18n/useTranslation.js';
import Button from '../../components/Button.jsx';
import Card from '../../components/Card.jsx';
import Modal from '../../components/Modal.jsx';
import Alert from '../../components/Alert.jsx';

export default function Settings() {
  const { t, lang, setLang } = useTranslation();
  const { theme, toggleTheme } = useTheme();
  const { role, setRole } = useRole();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [confirm, setConfirm] = useState(false);
  const [reviewerUsername, setReviewerUsername] = useState('');
  const [reviewerPassword, setReviewerPassword] = useState('');
  const [creatingReviewer, setCreatingReviewer] = useState(false);
  const [reviewerError, setReviewerError] = useState('');
  const [reviewerCreated, setReviewerCreated] = useState(false);
  const [reviewers, setReviewers] = useState([]);
  const [loadingReviewers, setLoadingReviewers] = useState(false);
  const [savingReviewerId, setSavingReviewerId] = useState(null);
  const [reviewerListError, setReviewerListError] = useState('');
  const [reviewerStatusSaved, setReviewerStatusSaved] = useState(false);
  const refreshReviewers = useCallback(async () => {
    setLoadingReviewers(true);
    setReviewerListError('');
    try {
      setReviewers(await getReviewers());
    } catch (error) {
      console.error('[Settings] Could not load reviewer accounts', error);
      setReviewerListError(error instanceof Error ? error.message : t('auth.reviewersLoadFailed'));
    } finally {
      setLoadingReviewers(false);
    }
  }, [t]);
  useEffect(() => {
    if (user?.role === 'admin') void refreshReviewers();
  }, [user?.role, refreshReviewers]);
  const updateReviewerStatus = async (reviewer) => {
    setSavingReviewerId(reviewer.id);
    setReviewerError('');
    setReviewerStatusSaved(false);
    try {
      const updated = await setReviewerActive(reviewer.id, !reviewer.is_active);
      setReviewers((current) => current.map((item) => item.id === updated.id ? updated : item));
      setReviewerStatusSaved(true);
    } catch (error) {
      console.error('[Settings] Could not update reviewer account', error);
      setReviewerError(error instanceof Error ? error.message : t('auth.signInFailed'));
    } finally {
      setSavingReviewerId(null);
    }
  };
  const submitReviewer = async (event) => {
    event.preventDefault();
    setCreatingReviewer(true);
    setReviewerError('');
    setReviewerCreated(false);
    try {
      await createReviewer(reviewerUsername, reviewerPassword);
      setReviewerUsername('');
      setReviewerPassword('');
      setReviewerCreated(true);
      await refreshReviewers();
    } catch (error) {
      console.error('[Settings] Could not create reviewer account', error);
      setReviewerError(error instanceof Error ? error.message : t('auth.signInFailed'));
    } finally {
      setCreatingReviewer(false);
    }
  };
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

    {user?.role === 'admin' && <Card className="fg-filter-panel">
      <h2>{t('auth.reviewerAccounts')}</h2>
      <p>{t('auth.reviewerAccountsDescription')}</p>
      <form onSubmit={submitReviewer} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', alignItems: 'end', gap: 12 }}>
        <label>{t('auth.reviewerUsername')}<input autoComplete="off" minLength={3} maxLength={64} required value={reviewerUsername} onChange={(event) => setReviewerUsername(event.target.value)} /></label>
        <label>{t('auth.temporaryPassword')}<input type="password" autoComplete="new-password" minLength={12} required value={reviewerPassword} onChange={(event) => setReviewerPassword(event.target.value)} /></label>
        <Button type="submit" loading={creatingReviewer}>{creatingReviewer ? t('auth.creatingReviewer') : t('auth.createReviewer')}</Button>
      </form>
      {reviewerCreated && <Alert variant="success" title={t('auth.reviewerCreated')} />}
      {reviewerError && <Alert variant="error" title={reviewerError} />}
      {reviewerStatusSaved && <Alert variant="success" title={t('auth.reviewerUpdated')} />}
      {reviewerListError && <Alert variant="error" title={reviewerListError}>
        <Button size="sm" onClick={() => void refreshReviewers()}>{t('common.retry')}</Button>
      </Alert>}
      {loadingReviewers
        ? <p role="status">{t('auth.reviewersLoading')}</p>
        : reviewers.map((reviewer) => <div key={reviewer.id} className="fg-setting-options">
          <span>{reviewer.username} · {t(reviewer.is_active ? 'auth.reviewerActive' : 'auth.reviewerInactive')}</span>
          <Button
            variant={reviewer.is_active ? 'danger' : 'secondary'}
            size="sm"
            disabled={Boolean(savingReviewerId)}
            loading={savingReviewerId === reviewer.id}
            onClick={() => void updateReviewerStatus(reviewer)}
          >
            {t(reviewer.is_active ? 'auth.deactivateReviewer' : 'auth.activateReviewer')}
          </Button>
        </div>)}
    </Card>}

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

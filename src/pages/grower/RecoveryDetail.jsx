import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CalendarClock,
  Camera,
  CheckSquare,
  Lightbulb,
  PlusCircle,
  ShieldAlert,
  Sprout,
  Trash2,
  WifiOff,
} from 'lucide-react';
import {
  addCaseCheckin,
  deleteRecoveryCase,
  getQueuedCaseCheckins,
  getRecoveryCase,
  getStoredCaseSecret,
  queueCaseCheckinOffline,
  saveStoredRecoveryCase,
} from '../../api.js';
import { LOW_CONFIDENCE_THRESHOLD, PROBLEM_TRANSLATION_KEYS } from '../../config.js';
import { useOffline } from '../../hooks/useOffline.js';
import { useTranslation } from '../../i18n/useTranslation.js';
import { useToast } from '../../components/ToastProvider.jsx';
import { useAlerts } from '../../context/AlertContext.jsx';
import Alert from '../../components/Alert.jsx';
import BeforeAfterSlider from '../../components/BeforeAfterSlider.jsx';
import Button from '../../components/Button.jsx';
import Card from '../../components/Card.jsx';
import CaseStatusBadge from '../../components/CaseStatusBadge.jsx';
import DamageTrendChart from '../../components/DamageTrendChart.jsx';
import Modal from '../../components/Modal.jsx';
import RiskBadge from '../../components/RiskBadge.jsx';
import Skeleton from '../../components/Skeleton.jsx';
import { ACCEPTED_IMAGE_TYPES, MAX_IMAGE_BYTES, compressImage } from '../../utils/image.js';

const PRACTICE_OPTIONS = [
  'pruned_infected_parts',
  'adjusted_watering',
  'improved_airflow',
  'cleaned_tools',
  'removed_fallen_debris',
  'consulted_agronomist',
  'monitored_only',
];

function problemKey(label) {
  return PROBLEM_TRANSLATION_KEYS[label] || 'common.unknown';
}

export default function RecoveryDetail() {
  const { code = '' } = useParams();
  const decodedCode = decodeURIComponent(code).toUpperCase();
  const { t, lang } = useTranslation();
  const toast = useToast();
  const navigate = useNavigate();
  const { isOffline } = useOffline();
  const { refreshAlerts } = useAlerts();

  const [caseData, setCaseData] = useState(null);
  const [queuedCheckins, setQueuedCheckins] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  // Check-in form state
  const [checkinOpen, setCheckinOpen] = useState(false);
  const [photo, setPhoto] = useState(null);
  const [preview, setPreview] = useState('');
  const [newSpots, setNewSpots] = useState(false);
  const [infectedRemoved, setInfectedRemoved] = useState(false);
  const [actionsTaken, setActionsTaken] = useState([]);
  const [note, setNote] = useState('');
  const [submittingCheckin, setSubmittingCheckin] = useState(false);
  const checkinInputRef = useRef(null);

  // Delete modal state
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [manualSecret, setManualSecret] = useState('');
  const [deleting, setDeleting] = useState(false);

  const storedSecret = getStoredCaseSecret(decodedCode);

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const loadCase = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const [data, queued] = await Promise.all([
        getRecoveryCase(decodedCode),
        getQueuedCaseCheckins(decodedCode),
      ]);
      setCaseData(data);
      setQueuedCheckins(queued);
      if (storedSecret) {
        saveStoredRecoveryCase({
          caseCode: data.caseCode,
          secret: storedSecret,
          problem: data.problem,
          area: data.area,
          startedAt: data.startedAt,
        });
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('errors.loadFailed'));
      const queued = await getQueuedCaseCheckins(decodedCode);
      setQueuedCheckins(queued);
    } finally {
      setLoading(false);
    }
  }, [decodedCode, storedSecret, t]);

  useEffect(() => {
    loadCase();
    const onSync = () => loadCase();
    window.addEventListener('fg-recovery-synced', onSync);
    return () => window.removeEventListener('fg-recovery-synced', onSync);
  }, [loadCase]);

  const selectCheckinFile = (file) => {
    if (!file || !ACCEPTED_IMAGE_TYPES.includes(file.type)) {
      toast(t('errors.invalidImage'), 'error');
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      toast(t('errors.imageTooLarge'), 'error');
      return;
    }
    setPhoto(file);
    setPreview(URL.createObjectURL(file));
  };

  const resetCheckinForm = () => {
    setPhoto(null);
    setPreview('');
    setNewSpots(false);
    setInfectedRemoved(false);
    setActionsTaken([]);
    setNote('');
    if (checkinInputRef.current) checkinInputRef.current.value = '';
  };

  const toggleAction = (actionKey) => {
    setActionsTaken((prev) =>
      prev.includes(actionKey)
        ? prev.filter((item) => item !== actionKey)
        : [...prev, actionKey],
    );
  };

  const handleCheckinSubmit = async (event) => {
    event.preventDefault();
    if (!photo) {
      toast(t('recovery.new.photoRequired'), 'error');
      return;
    }
    setSubmittingCheckin(true);
    try {
      const compressed = await compressImage(photo);
      if (isOffline) {
        await queueCaseCheckinOffline(decodedCode, {
          photo: compressed,
          newSpots,
          infectedPartsRemoved: infectedRemoved,
          actionsTaken,
          note: note.trim(),
          takenAt: new Date().toISOString(),
          secret: storedSecret,
        });
        setQueuedCheckins(await getQueuedCaseCheckins(decodedCode));
        toast(t('recovery.offline.queuedToast'), 'success');
        resetCheckinForm();
        setCheckinOpen(false);
      } else {
        const updated = await addCaseCheckin(decodedCode, {
          photo: compressed,
          newSpots,
          infectedPartsRemoved: infectedRemoved,
          actionsTaken,
          note: note.trim(),
          secret: storedSecret,
        });
        setCaseData(updated);
        if (updated.reportCreated) {
          await refreshAlerts();
        }
        toast(t('recovery.checkin.savedToast'), 'success');
        resetCheckinForm();
        setCheckinOpen(false);
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : t('errors.uploadFailed'), 'error');
    } finally {
      setSubmittingCheckin(false);
    }
  };

  const handleDelete = async () => {
    const secretToUse = storedSecret || manualSecret.trim();
    if (!secretToUse) {
      toast(t('recovery.detail.secretRequired'), 'error');
      return;
    }
    setDeleting(true);
    try {
      await deleteRecoveryCase(decodedCode, secretToUse);
      toast(t('recovery.detail.deletedToast'), 'success');
      navigate('/grower/recovery');
    } catch (err) {
      toast(err instanceof Error ? err.message : t('errors.generic'), 'error');
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <main className="fg-recovery-page">
        <Skeleton variant="block" style={{ height: 140 }} />
        <Skeleton variant="block" style={{ height: 220, marginTop: 16 }} />
      </main>
    );
  }

  if (!caseData) {
    return (
      <main className="fg-recovery-page">
        <div className="fg-recovery-back">
          <Link to="/grower/recovery" className="fg-text-link">
            <ArrowLeft size={16} /> {t('recovery.new.backToList')}
          </Link>
        </div>
        <Alert variant="error" title={t('recovery.detail.notFoundTitle')} message={errorMsg || t('errors.loadFailed')}>
          <Button size="sm" onClick={loadCase}>{t('common.retry')}</Button>
        </Alert>
      </main>
    );
  }

  const checkins = caseData.checkins || [];
  const firstCheckin = checkins[0] || null;
  const latestCheckin = checkins[checkins.length - 1] || null;
  const latestUncertain =
    latestCheckin
    && (latestCheckin.aiStatus !== 'available'
      || latestCheckin.predictedProblem === 'uncertain'
      || (latestCheckin.confidence != null && latestCheckin.confidence < LOW_CONFIDENCE_THRESHOLD));
  const localizedAdvice = caseData.advice?.[lang] || caseData.advice?.en;
  const isDue =
    caseData.nextCheckDue
    && caseData.status !== 'recovered'
    && caseData.status !== 'closed'
    && new Date(caseData.nextCheckDue).getTime() <= Date.now();

  return (
    <main className="fg-recovery-page">
      <div className="fg-recovery-back">
        <Link to="/grower/recovery" className="fg-text-link">
          <ArrowLeft size={16} /> {t('recovery.new.backToList')}
        </Link>
      </div>

      <header className="fg-page-heading fg-recovery-heading">
        <div>
          <span className="fg-eyebrow"><Sprout size={15} />{caseData.caseCode}</span>
          <h1>{t(problemKey(caseData.problemLabel))}</h1>
          <p>{t('common.zone')}: {caseData.area} · {t('recovery.detail.startedOn', { date: new Date(caseData.startedAt).toLocaleDateString() })}</p>
        </div>
        <div className="fg-recovery-header-actions">
          <CaseStatusBadge status={caseData.status} />
          <Button onClick={() => setCheckinOpen((open) => !open)}>
            <PlusCircle size={18} />{t('recovery.detail.addCheckinButton')}
          </Button>
          <Button variant="danger" size="sm" onClick={() => setDeleteOpen(true)}>
            <Trash2 size={16} />{t('recovery.detail.deleteButton')}
          </Button>
        </div>
      </header>

      {queuedCheckins.length > 0 && (
        <Alert
          variant="warning"
          title={t('recovery.offline.pendingTitle', { count: queuedCheckins.length })}
          message={t('recovery.offline.pendingMessage')}
        />
      )}

      {latestUncertain && (
        <Alert
          variant="warning"
          title={
            latestCheckin.aiStatus !== 'available'
              ? t('grower.checkRoses.analysisUnavailableTitle')
              : t('grower.checkRoses.lowConfidenceTitle')
          }
          message={t('recovery.detail.aiFallbackNotice', {
            problem: t(problemKey(caseData.problemLabel)),
          })}
        />
      )}

      {checkinOpen && (
        <Card className="fg-checkin-drawer">
          <div className="fg-checkin-drawer-header">
            <h2>{t('recovery.checkin.formTitle')}</h2>
            <p className="text-muted">{t('recovery.checkin.formSubtitle')}</p>
          </div>
          <div className="fg-checkin-tips-inline">
            <Lightbulb size={16} />
            <span>
              {t('recovery.tips.sameAngle')} · {t('recovery.tips.daylight')} · {t('recovery.tips.sameLeaf')}
            </span>
          </div>
          <form onSubmit={handleCheckinSubmit} className="fg-recovery-form">
            <input
              ref={checkinInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              capture="environment"
              hidden
              onChange={(event) => {
                selectCheckinFile(event.target.files?.[0]);
                event.currentTarget.value = '';
              }}
            />
            <div className="fg-form-group">
              <label className="fg-form-label">{t('recovery.checkin.photoLabel')}</label>
              {!preview ? (
                <div
                  className="fg-upload-area"
                  role="button"
                  tabIndex={0}
                  onClick={() => checkinInputRef.current?.click()}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      checkinInputRef.current?.click();
                    }
                  }}
                >
                  <span className="fg-upload-icon"><Camera size={24} /></span>
                  <strong>{t('grower.checkRoses.uploadButton')}</strong>
                  <small>{t('grower.checkRoses.uploadFileSizeHint')}</small>
                </div>
              ) : (
                <div className="fg-preview-card">
                  <div className="fg-preview-frame"><img src={preview} alt={t('aria.photoPreview')} /></div>
                  <Button type="button" variant="secondary" size="sm" onClick={() => checkinInputRef.current?.click()}>
                    {t('grower.checkRoses.replacePhoto')}
                  </Button>
                </div>
              )}
            </div>

            <div className="fg-checkin-questions">
              <label className="fg-checkbox-row">
                <input
                  type="checkbox"
                  checked={newSpots}
                  onChange={(event) => setNewSpots(event.target.checked)}
                />
                <span>{t('recovery.checkin.newSpotsQuestion')}</span>
              </label>
              <label className="fg-checkbox-row">
                <input
                  type="checkbox"
                  checked={infectedRemoved}
                  onChange={(event) => setInfectedRemoved(event.target.checked)}
                />
                <span>{t('recovery.checkin.infectedPartsRemoved')}</span>
              </label>
            </div>

            <fieldset className="fg-form-group fg-practices-fieldset">
              <legend className="fg-form-label">{t('recovery.checkin.actionsTaken')}</legend>
              <div className="fg-practices-grid">
                {PRACTICE_OPTIONS.map((key) => (
                  <label key={key} className="fg-checkbox-row">
                    <input
                      type="checkbox"
                      checked={actionsTaken.includes(key)}
                      onChange={() => toggleAction(key)}
                    />
                    <span>{t(`recovery.practices.${key}`)}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="fg-form-group">
              <label htmlFor="fg-checkin-note" className="fg-form-label">
                {t('recovery.checkin.noteLabel')} ({t('common.optional')})
              </label>
              <textarea
                id="fg-checkin-note"
                className="fg-textarea"
                rows={2}
                maxLength={500}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder={t('recovery.checkin.notePlaceholder')}
              />
            </div>

            <div className="fg-modal-actions">
              <Button type="button" variant="ghost" onClick={() => { resetCheckinForm(); setCheckinOpen(false); }}>
                {t('common.cancel')}
              </Button>
              <Button type="submit" loading={submittingCheckin}>
                {isOffline ? <><WifiOff size={16} /> {t('recovery.offline.saveButton')}</> : t('recovery.checkin.submitButton')}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {caseData.changeDirection && (
        <Card className="fg-monitor-card">
          <span className="fg-eyebrow">{t('recovery.monitoring.title')}</span>
          <h2 className="fg-healing-headline">
            {t(`recovery.monitoring.direction.${caseData.changeDirection}`)}
          </h2>
          {caseData.changeSummary && (
            <p className="text-muted">{caseData.changeSummary}</p>
          )}
          {caseData.possiblyResolved && (
            <p className="fg-monitor-flag fg-monitor-flag-healthy">
              <Sprout size={16} /> {t('recovery.monitoring.possiblyResolved')}
            </p>
          )}
          {caseData.expertReviewRequested && (
            <p className="fg-monitor-flag fg-monitor-flag-review">
              <ShieldAlert size={16} /> {t('recovery.monitoring.expertReview')}
            </p>
          )}
        </Card>
      )}
      <section className="fg-recovery-summary-grid">
        <Card className="fg-healing-card">
          <span className="fg-eyebrow">{t('recovery.detail.healingCardTitle')}</span>
          <h2 className="fg-healing-headline">
            {caseData.measurable
              ? t('recovery.detail.healingSummary', { percent: caseData.healingPercent })
              : t('recovery.detail.notEnoughDamage')}
          </h2>
          <div className="fg-healing-metrics">
            <span>{t('recovery.detail.baselineDamage')}: <strong>{(caseData.baselineDamageFraction * 100).toFixed(1)}%</strong></span>
            <span>{t('recovery.detail.latestDamage')}: <strong>{(caseData.currentDamageFraction * 100).toFixed(1)}%</strong></span>
          </div>
          <div className="fg-reliability-row">
            <span className={`fg-reliability-badge is-${caseData.reliability}`}>
              <ShieldAlert size={14} />
              {t(`recovery.reliability.${caseData.reliability}`)}
            </span>
            {caseData.reliabilityReasons?.length > 0 && (
              <small className="text-muted">
                {caseData.reliabilityReasons.map((reason) => t(`recovery.reliabilityReasons.${reason}`)).join(' · ')}
              </small>
            )}
          </div>
          <p className="fg-prototype-note">{caseData.notice}</p>
        </Card>

        <Card className="fg-schedule-card">
          <span className="fg-eyebrow"><CalendarClock size={15} />{t('recovery.detail.nextCheckTitle')}</span>
          {caseData.status === 'recovered' ? (
            <>
              <h2>{t('recovery.detail.recoveredTitle')}</h2>
              <p className="text-muted">{t('recovery.detail.recoveredSubtitle')}</p>
            </>
          ) : caseData.nextCheckDue ? (
            <>
              <h2>{new Date(caseData.nextCheckDue).toLocaleDateString()}</h2>
              <p className={isDue ? 'fg-due-warning' : 'text-muted'}>
                {isDue ? t('recovery.detail.checkOverdue') : t('recovery.detail.checkWindowNote')}
              </p>
            </>
          ) : (
            <p className="text-muted">{t('recovery.detail.checkWindowNote')}</p>
          )}
          <div className="fg-device-note">
            <small>{t('recovery.list.deviceOnlyShort')}</small>
          </div>
        </Card>
      </section>

      <section className="fg-recovery-visual-grid">
        <Card>
          <h2>{t('recovery.detail.trendTitle')}</h2>
          <p className="text-muted">{t('recovery.detail.trendSubtitle')}</p>
          <DamageTrendChart
            checkins={checkins}
            recoveryThreshold={caseData.recoveryThreshold}
          />
        </Card>

        {checkins.length >= 2 && firstCheckin?.imageUrl && latestCheckin?.imageUrl && (
          <Card>
            <h2>{t('recovery.detail.compareTitle')}</h2>
            <p className="text-muted">{t('recovery.detail.compareSubtitle')}</p>
            <BeforeAfterSlider
              beforeUrl={firstCheckin.imageUrl}
              afterUrl={latestCheckin.imageUrl}
              beforeDate={firstCheckin.takenAt}
              afterDate={latestCheckin.takenAt}
            />
          </Card>
        )}
      </section>

      {localizedAdvice && (
        <section className="fg-recovery-advice-grid">
          <Card>
            <div className="fg-advice-header">
              <h2>{t('recovery.advice.title')}</h2>
              <span className="fg-review-tag">{caseData.advice.review_status}</span>
            </div>
            <ul className="fg-advice-list">
              {localizedAdvice.steps.map((step, idx) => (
                <li key={idx}>{step}</li>
              ))}
            </ul>
            <div className="fg-agronomist-box">
              <strong>{t('recovery.advice.agronomistTitle')}</strong>
              <p>{localizedAdvice.agronomist_referral}</p>
            </div>
          </Card>

          <Card>
            <h2><CheckSquare size={18} /> {t('recovery.advice.signsTitle')}</h2>
            <p className="text-muted">{t('recovery.advice.signsSubtitle')}</p>
            <ul className="fg-signs-list">
              {localizedAdvice.signs_of_recovery.map((sign, idx) => (
                <li key={idx}>{sign}</li>
              ))}
            </ul>
          </Card>
        </section>
      )}

      <Card>
        <h2>{t('recovery.detail.timelineTitle')}</h2>
        <div className="fg-timeline-list">
          {[...checkins].reverse().map((item, revIdx) => {
            const num = checkins.length - revIdx;
            return (
              <article key={item.id} className="fg-timeline-item">
                {item.imageUrl && (
                  <img
                    src={item.imageUrl}
                    alt={t('recovery.detail.checkinPhotoAlt', { n: num })}
                    className="fg-timeline-thumb"
                  />
                )}
                <div className="fg-timeline-body">
                  <div className="fg-timeline-top">
                    <strong>#{num} · {new Date(item.takenAt).toLocaleString()}</strong>
                    <RiskBadge level={item.severity} category="severity" />
                  </div>
                  <p className="fg-timeline-metrics">
                    {t('recovery.detail.visibleDamageValue', { value: (item.damageFraction * 100).toFixed(1) })}
                    {' · '}
                    {item.newSpots ? t('recovery.detail.newSpotsYes') : t('recovery.detail.newSpotsNo')}
                    {item.infectedPartsRemoved ? ` · ${t('recovery.detail.infectedRemovedYes')}` : ''}
                  </p>
                  {item.actionsTaken?.length > 0 && (
                    <div className="fg-timeline-tags">
                      {item.actionsTaken.map((act) => (
                        <span key={act} className="fg-practice-chip">{t(`recovery.practices.${act}`)}</span>
                      ))}
                    </div>
                  )}
                  {item.note && <p className="fg-timeline-note">{item.note}</p>}
                </div>
              </article>
            );
          })}
        </div>
      </Card>

      <Modal
        isOpen={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title={t('recovery.detail.deleteModalTitle')}
      >
        <p>{t('recovery.detail.deleteModalMessage')}</p>
        {!storedSecret && (
          <div className="fg-form-group" style={{ marginTop: 12 }}>
            <label htmlFor="fg-delete-secret" className="fg-form-label">
              {t('recovery.detail.secretInputLabel')}
            </label>
            <input
              id="fg-delete-secret"
              type="password"
              className="fg-input"
              value={manualSecret}
              onChange={(event) => setManualSecret(event.target.value)}
              placeholder={t('recovery.detail.secretInputPlaceholder')}
            />
          </div>
        )}
        <div className="fg-modal-actions">
          <Button variant="ghost" onClick={() => setDeleteOpen(false)}>{t('common.cancel')}</Button>
          <Button variant="danger" loading={deleting} onClick={handleDelete}>
            {t('recovery.detail.deleteConfirmButton')}
          </Button>
        </div>
      </Modal>
    </main>
  );
}

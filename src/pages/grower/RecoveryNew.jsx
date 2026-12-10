import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Camera, ImagePlus, Lightbulb, Sprout } from 'lucide-react';
import { createRecoveryCase, getBackendHealth } from '../../api.js';
import { useOffline } from '../../hooks/useOffline.js';
import { useTranslation } from '../../i18n/useTranslation.js';
import { useToast } from '../../components/ToastProvider.jsx';
import { useAlerts } from '../../context/AlertContext.jsx';
import Alert from '../../components/Alert.jsx';
import Button from '../../components/Button.jsx';
import Card from '../../components/Card.jsx';
import { ACCEPTED_IMAGE_TYPES, MAX_IMAGE_BYTES, compressImage } from '../../utils/image.js';

const PROBLEM_OPTIONS = [
  { value: 'spider_mite', labelKey: 'common.problems.spiderMite' },
  { value: 'thrips', labelKey: 'common.problems.thrips' },
  { value: 'powdery_mildew', labelKey: 'common.problems.powderyMildew' },
  { value: 'downy_mildew', labelKey: 'common.problems.downyMildew' },
  { value: 'grey_mould', labelKey: 'common.problems.greyMould' },
  { value: 'black_spot', labelKey: 'common.problems.blackSpot' },
  { value: 'healthy', labelKey: 'common.problems.healthy' },
];

const PRACTICE_OPTIONS = [
  'pruned_infected_parts',
  'adjusted_watering',
  'improved_airflow',
  'cleaned_tools',
  'removed_fallen_debris',
  'consulted_agronomist',
  'monitored_only',
];

export default function RecoveryNew() {
  const { t } = useTranslation();
  const toast = useToast();
  const navigate = useNavigate();
  const { isOffline } = useOffline();
  const { refreshAlerts } = useAlerts();
  const inputRef = useRef(null);

  const [photo, setPhoto] = useState(null);
  const [preview, setPreview] = useState('');
  const [problem, setProblem] = useState('black_spot');
  const [area, setArea] = useState('');
  const [areas, setAreas] = useState(['Gishari Flower Park']);
  const [aiStatus, setAiStatus] = useState('checking');
  const [infectedRemoved, setInfectedRemoved] = useState(false);
  const [actionsTaken, setActionsTaken] = useState([]);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  useEffect(() => {
    let active = true;
    getBackendHealth()
      .then((health) => {
        if (!active) return;
        setAiStatus(health.aiStatus);
        setAreas(health.areas);
        setArea((prev) => prev || health.areas[0] || '');
      })
      .catch(() => {
        if (active) setAiStatus('unknown');
      });
    return () => { active = false; };
  }, []);

  const selectFile = (file) => {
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
    setErrorMsg('');
  };

  const toggleAction = (actionKey) => {
    setActionsTaken((prev) =>
      prev.includes(actionKey)
        ? prev.filter((item) => item !== actionKey)
        : [...prev, actionKey],
    );
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!photo) {
      setErrorMsg(t('recovery.new.photoRequired'));
      return;
    }
    if (isOffline) {
      setErrorMsg(t('recovery.new.offlineBlocked'));
      return;
    }
    setSubmitting(true);
    setErrorMsg('');
    try {
      const compressed = await compressImage(photo);
      const created = await createRecoveryCase({
        photo: compressed,
        problem,
        area: area || areas[0],
        newSpots: true,
        infectedPartsRemoved: infectedRemoved,
        actionsTaken,
        note: note.trim(),
      });
      await refreshAlerts();
      toast(t('recovery.new.createSuccess', { code: created.caseCode }), 'success');
      navigate(`/grower/recovery/${encodeURIComponent(created.caseCode)}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : t('errors.generic');
      setErrorMsg(msg);
      toast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="fg-recovery-page">
      <div className="fg-recovery-back">
        <Link to="/grower/recovery" className="fg-text-link">
          <ArrowLeft size={16} /> {t('recovery.new.backToList')}
        </Link>
      </div>

      <header className="fg-page-heading">
        <div>
          <span className="fg-eyebrow"><Sprout size={15} />{t('recovery.eyebrow')}</span>
          <h1>{t('recovery.new.title')}</h1>
          <p>{t('recovery.new.subtitle')}</p>
        </div>
      </header>

      {aiStatus === 'unavailable' && (
        <Alert
          variant="warning"
          title={t('grower.checkRoses.aiPendingTitle')}
          message={t('recovery.new.aiUnavailableNote')}
        />
      )}

      {isOffline && (
        <Alert
          variant="warning"
          title={t('recovery.new.offlineBlockedTitle')}
          message={t('recovery.new.offlineBlocked')}
        />
      )}

      <div className="fg-check-grid">
        <Card className="fg-recovery-form-card">
          <form onSubmit={handleSubmit} className="fg-recovery-form">
            <input
              ref={inputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              capture="environment"
              hidden
              onChange={(event) => {
                selectFile(event.target.files?.[0]);
                event.currentTarget.value = '';
              }}
            />

            <div className="fg-form-group">
              <label className="fg-form-label">{t('recovery.new.photoLabel')}</label>
              {!preview ? (
                <div
                  className="fg-upload-area"
                  role="button"
                  tabIndex={0}
                  onClick={() => inputRef.current?.click()}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      inputRef.current?.click();
                    }
                  }}
                >
                  <span className="fg-upload-icon"><Camera size={26} /></span>
                  <strong>{t('grower.checkRoses.uploadTitle')}</strong>
                  <small>{t('grower.checkRoses.uploadFileSizeHint')}</small>
                </div>
              ) : (
                <div className="fg-preview-card">
                  <div className="fg-preview-frame">
                    <img src={preview} alt={t('aria.photoPreview')} />
                  </div>
                  <div className="fg-preview-actions">
                    <Button type="button" variant="secondary" size="sm" onClick={() => inputRef.current?.click()}>
                      <ImagePlus size={16} />{t('grower.checkRoses.replacePhoto')}
                    </Button>
                  </div>
                </div>
              )}
            </div>

            <div className="fg-form-group">
              <label htmlFor="fg-recovery-problem" className="fg-form-label">
                {t('recovery.new.problemLabel')}
              </label>
              <select
                id="fg-recovery-problem"
                className="fg-select"
                value={problem}
                onChange={(event) => setProblem(event.target.value)}
              >
                {PROBLEM_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {t(opt.labelKey)}
                  </option>
                ))}
              </select>
              <small className="text-muted">{t('recovery.new.problemHint')}</small>
            </div>

            <div className="fg-form-group">
              <label htmlFor="fg-recovery-area" className="fg-form-label">
                {t('common.zone')}
              </label>
              <select
                id="fg-recovery-area"
                className="fg-select"
                value={area}
                onChange={(event) => setArea(event.target.value)}
              >
                {areas.map((zone) => (
                  <option key={zone} value={zone}>{zone}</option>
                ))}
              </select>
              <small className="text-muted">{t('recovery.new.zonePrivacyHint')}</small>
            </div>

            <div className="fg-form-group">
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
              <label htmlFor="fg-recovery-note" className="fg-form-label">
                {t('recovery.checkin.noteLabel')} ({t('common.optional')})
              </label>
              <textarea
                id="fg-recovery-note"
                className="fg-textarea"
                rows={2}
                maxLength={500}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder={t('recovery.checkin.notePlaceholder')}
              />
            </div>

            {errorMsg && <Alert variant="error" message={errorMsg} />}

            <Button type="submit" loading={submitting} disabled={isOffline}>
              {t('recovery.new.submitButton')}
            </Button>
          </form>
        </Card>

        <aside className="fg-photo-guide">
          <Card>
            <span className="fg-photo-guide-icon"><Lightbulb size={19} /></span>
            <h2>{t('recovery.tips.title')}</h2>
            <ul>
              <li>{t('recovery.tips.sameAngle')}</li>
              <li>{t('recovery.tips.daylight')}</li>
              <li>{t('recovery.tips.sameLeaf')}</li>
            </ul>
            <div className="fg-photo-guide-note">
              <strong>{t('recovery.list.deviceOnlyTitle')}</strong>
              <p>{t('recovery.list.deviceOnlyMessage')}</p>
            </div>
          </Card>
        </aside>
      </div>
    </main>
  );
}

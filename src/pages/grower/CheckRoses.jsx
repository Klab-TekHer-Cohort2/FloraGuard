import { useEffect, useRef, useState } from 'react';
import { Camera, ImagePlus, Lightbulb, RotateCcw, Trash2, Upload } from 'lucide-react';
import { LOW_CONFIDENCE_THRESHOLD, PROBLEM_TRANSLATION_KEYS } from '../../config.js';
import { getAIStatus, queueReportOffline, submitReport } from '../../api.js';
import { DISEASE_LIBRARY, LABEL_TO_LIBRARY } from '../../data/diseaseLibrary.js';
import DiseaseAdviceCard from '../../components/DiseaseAdviceCard.jsx';
import { useOffline } from '../../hooks/useOffline.js';
import { useTranslation } from '../../i18n/useTranslation.js';
import { useToast } from '../../components/ToastProvider.jsx';
import { useAlerts } from '../../context/AlertContext.jsx';
import Button from '../../components/Button.jsx';
import Card from '../../components/Card.jsx';
import Alert from '../../components/Alert.jsx';
import Modal from '../../components/Modal.jsx';
import SeverityMeter from '../../components/SeverityMeter.jsx';
import RiskBadge from '../../components/RiskBadge.jsx';
import Skeleton from '../../components/Skeleton.jsx';

async function compressImage(file) {
  const imageUrl = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = imageUrl;
    await image.decode();
    const scale = Math.min(1, 1280 / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(image.width * scale);
    canvas.height = Math.round(image.height * scale);
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve, reject) => canvas.toBlob((result) => result ? resolve(result) : reject(new Error('Could not compress photo')), 'image/jpeg', 0.8));
    return blob;
  } finally {
    URL.revokeObjectURL(imageUrl);
  }
}

export default function CheckRoses() {
  const { t } = useTranslation();
  const toast = useToast();
  const { refreshAlerts } = useAlerts();
  const { isOffline } = useOffline();
  const inputRef = useRef(null);
  const [photo, setPhoto] = useState(null);
  const [preview, setPreview] = useState('');
  const [result, setResult] = useState(null);
  const [state, setState] = useState('idle');
  const [aiModelStatus, setAIModelStatus] = useState('checking');
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  useEffect(() => {
    let active = true;
    getAIStatus()
      .then((status) => {
        if (active) setAIModelStatus(status);
      })
      .catch((error) => {
        console.error('[CheckRoses] Could not verify AI model status', error);
        if (active) setAIModelStatus('unknown');
      });
    return () => { active = false; };
  }, []);
  const selectFile = (file) => {
    if (!file || !['image/jpeg', 'image/png'].includes(file.type)) { toast(t('errors.invalidImage'), 'error'); return; }
    if (file.size > 10 * 1024 * 1024) { toast(t('errors.imageTooLarge'), 'error'); return; }
    setPhoto(file);
    setPreview(URL.createObjectURL(file));
    setResult(null);
    setState('preview');
  };
  const reset = () => {
    setPhoto(null);
    setPreview('');
    setResult(null);
    setErrorMessage('');
    setState('idle');
    if (inputRef.current) inputRef.current.value = '';
  };
  const analyse = async () => {
    if (!photo) return;
    setState('analysing');
    try {
      const compressed = await compressImage(photo);
      if (isOffline) {
        setResult({
          problem: 'Unknown',
          severity: 'Unknown',
          confidence: null,
          riskLevel: 'Unknown',
          riskReasons: [],
          advice: [],
          photo: compressed,
          submitted: false,
          offline: true,
        });
      } else {
        const report = await submitReport(compressed);
        setResult({ ...report, photo: compressed, submitted: true });
        await refreshAlerts();
      }
      setState('result');
    } catch (error) {
      console.error('[CheckRoses] Analysis failed', error);
      setErrorMessage(error instanceof Error ? error.message : t('grower.checkRoses.errorMessage'));
      setState('error');
    }
  };
  const share = async () => {
    if (!result?.photo) return;
    setSubmitting(true);
    try {
      if (isOffline) {
        await queueReportOffline(result.photo);
        toast(t('grower.checkRoses.offlineQueued'), 'success');
        reset();
      } else {
        const report = await submitReport(result.photo);
        setResult({ ...report, photo: result.photo, submitted: true });
        await refreshAlerts();
        toast(t('grower.checkRoses.submitSuccess'), 'success');
      }
    } catch (error) {
      console.error('[CheckRoses] Could not submit report', error);
      toast(error instanceof Error ? error.message : t('grower.checkRoses.submitError'), 'error');
    } finally { setSubmitting(false); }
  };
  const hasConfidence = result?.confidence != null && Number.isFinite(result.confidence);
  const needsReview = result && (!hasConfidence || result.confidence < LOW_CONFIDENCE_THRESHOLD || result.problem === 'Unknown');
  const previewButtonLabel = isOffline
    ? 'grower.checkRoses.offlinePreviewButton'
    : aiModelStatus === 'available'
      ? 'grower.checkRoses.analyse'
      : aiModelStatus === 'unavailable'
        ? 'grower.checkRoses.submitWithoutAI'
        : 'grower.checkRoses.submitWhenAIUnknown';
  const progressMessage = isOffline
    ? 'grower.checkRoses.preparingOfflineReport'
    : aiModelStatus === 'available'
      ? 'grower.checkRoses.analysing'
      : aiModelStatus === 'unavailable'
        ? 'grower.checkRoses.submittingWithoutAI'
        : 'grower.checkRoses.submittingWhenAIUnknown';
  const hasPrediction = result?.aiStatus === 'available'
    && result.problem
    && result.problem !== 'Unknown';

  return <main className="fg-check-page">
    <header className="fg-page-heading">
      <div>
        <span className="fg-eyebrow"><Camera size={15} />{t('grower.checkRoses.workspace')}</span>
        <h1>{t('grower.checkRoses.title')}</h1>
        <p>{t('grower.checkRoses.uploadInstruction')}</p>
      </div>
    </header>
    {!isOffline && aiModelStatus === 'unavailable' && <Alert variant="warning" title={t('grower.checkRoses.aiPendingTitle')} message={t('grower.checkRoses.aiPendingMessage')} />}
    {!isOffline && aiModelStatus === 'unknown' && <Alert variant="warning" title={t('grower.checkRoses.aiStatusUnknownTitle')} message={t('grower.checkRoses.aiStatusUnknownMessage')} />}

    <div className="fg-check-grid">
      <section className="fg-check-main" aria-label={t('grower.checkRoses.ariaUploadArea')}>
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png"
          capture="environment"
          onChange={(event) => {
            selectFile(event.target.files?.[0]);
            event.currentTarget.value = '';
          }}
          hidden
          aria-label={t('grower.checkRoses.uploadButton')}
        />
        {state === 'idle' && <Card
          className={`fg-upload-area${isDragging ? ' is-dragging' : ''}`}
          onClick={() => inputRef.current?.click()}
          keyboardInteractive={false}
          role="group"
          onDragEnter={(event) => { event.preventDefault(); setIsDragging(true); }}
          onDragOver={(event) => event.preventDefault()}
          onDragLeave={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) setIsDragging(false);
          }}
          onDrop={(event) => {
            event.preventDefault();
            setIsDragging(false);
            selectFile(event.dataTransfer.files?.[0]);
          }}
        >
          <span className="fg-upload-icon"><Camera size={28} /></span>
          <h2>{t('grower.checkRoses.uploadTitle')}</h2>
          <p>{t('grower.checkRoses.uploadDragDrop')}</p>
          <Button onClick={(event) => { event.stopPropagation(); inputRef.current?.click(); }}>
            <ImagePlus size={18} />{t('grower.checkRoses.uploadButton')}
          </Button>
          <small>{t('grower.checkRoses.uploadFileSizeHint')}</small>
        </Card>}

        {state === 'preview' && <Card className="fg-preview-card">
          <div className="fg-preview-frame"><img src={preview} alt={t('aria.photoPreview')} /></div>
          <div className="fg-preview-actions">
            <Button onClick={analyse}><Upload size={18} />{t(previewButtonLabel)}</Button>
            <Button variant="secondary" onClick={() => inputRef.current?.click()}><ImagePlus size={18} />{t('grower.checkRoses.replacePhoto')}</Button>
            <Button variant="secondary" onClick={() => setConfirmDiscard(true)}><RotateCcw size={18} />{t('grower.checkRoses.retake')}</Button>
            <Button variant="ghost" onClick={reset}><Trash2 size={17} />{t('grower.checkRoses.removePhoto')}</Button>
          </div>
        </Card>}

        {state === 'analysing' && <Card className="fg-analysis-loading" aria-live="polite">
          <span className="fg-upload-icon"><Camera size={25} /></span>
          <h2>{t(progressMessage)}</h2>
          <p className="text-muted">{t('grower.checkRoses.analysingSubtitle')}</p>
          <Skeleton variant="block" />
        </Card>}

        {state === 'error' && <Alert variant="error" title={t('grower.checkRoses.errorTitle')} message={errorMessage || t('grower.checkRoses.errorMessage')}>
          <div className="fg-error-actions"><Button onClick={analyse}>{t('grower.checkRoses.errorRetry')}</Button></div>
        </Alert>}

        {state === 'result' && result && <Card className="fg-result-card" aria-label={t('grower.checkRoses.ariaResult')}>
          {result.submitted && <Alert variant="success" message={t('grower.checkRoses.submitSuccess')} />}
          {needsReview
            ? <Alert variant="warning"
              title={t(result.offline ? 'grower.checkRoses.offlineAnalysisTitle' : result.aiStatus === 'unavailable' ? 'grower.checkRoses.analysisUnavailableTitle' : 'grower.checkRoses.lowConfidenceTitle')}
              message={t(result.offline ? 'grower.checkRoses.offlineAnalysisMessage' : result.aiStatus === 'unavailable' ? 'grower.checkRoses.analysisUnavailableMessage' : 'grower.checkRoses.lowConfidenceMessage')} />
            : <h2>{t('grower.checkRoses.resultTitle')}</h2>}
          <p className="fg-result-label">{t(hasPrediction ? 'grower.checkRoses.predictionLabel' : 'grower.checkRoses.noConfirmedDiagnosis')}</p>
          <h2 className="fg-result-problem">{hasPrediction
            ? t(PROBLEM_TRANSLATION_KEYS[result.problem] || 'common.unknown')
            : t('common.unknown')}</h2>
          <div className="fg-result-metrics">
            <div><span>{t('common.severity')}</span><RiskBadge level={result.severity} category="severity" /></div>
            <div><span>{t('dashboard.areaRisk')}</span><RiskBadge level={result.riskLevel || 'Unknown'} /></div>
          </div>
          {hasConfidence
            ? <div className="fg-confidence"><SeverityMeter value={result.confidence} label={t('grower.checkRoses.confidence')} ariaLabel={t('aria.confidenceMeter', { value: result.confidence })} /></div>
            : <p className="text-muted">{t('grower.checkRoses.confidenceUnavailable')}</p>}
          {result.riskReasons?.length > 0 && <><h3>{t('grower.checkRoses.advice')}</h3><ul>{result.riskReasons.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}</ul></>}
          {hasPrediction && DISEASE_LIBRARY[LABEL_TO_LIBRARY[result.problem]] && (
            <DiseaseAdviceCard
              entry={DISEASE_LIBRARY[LABEL_TO_LIBRARY[result.problem]]}
              initialExpanded={false}
            />
          )}
          <p className="text-muted">{t('grower.checkRoses.disclaimer')}</p>
          <div className="fg-result-actions">
            {!result.submitted && <Button loading={submitting} onClick={share}>{t(isOffline ? 'grower.checkRoses.offlineQueueButton' : 'grower.checkRoses.submitToMap')}</Button>}
            <Button variant="secondary" onClick={reset}>{t('grower.checkRoses.checkAnother')}</Button>
          </div>
        </Card>}
      </section>

      <aside className="fg-photo-guide">
        <Card>
          <span className="fg-photo-guide-icon"><Lightbulb size={19} /></span>
          <h2>{t('grower.checkRoses.photoTipsTitle')}</h2>
          <ul>{['photoTipOne', 'photoTipTwo', 'photoTipThree'].map((key) => <li key={key}>{t(`grower.checkRoses.${key}`)}</li>)}</ul>
          <div className="fg-photo-guide-note"><strong>{t('grower.checkRoses.reviewNoticeTitle')}</strong><p>{t('grower.checkRoses.reviewNoticeMessage')}</p></div>
        </Card>
      </aside>
    </div>
    <Modal isOpen={confirmDiscard} onClose={() => setConfirmDiscard(false)} title={t('grower.checkRoses.discardConfirm')}>
      <div className="fg-modal-actions">
        <Button variant="ghost" onClick={() => setConfirmDiscard(false)}>{t('grower.checkRoses.discardNo')}</Button>
        <Button variant="danger" onClick={() => { setConfirmDiscard(false); reset(); }}>{t('grower.checkRoses.discardYes')}</Button>
      </div>
    </Modal>
  </main>;
}

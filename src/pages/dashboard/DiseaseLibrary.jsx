/**
 * DiseaseLibrary — Agronomist reference page.
 *
 * Presents the full disease and pest reference library for all 7 AI classes.
 * Photos are reference images from Mendeley Rose Dataset v3 (CC BY 4.0).
 */
import { useState } from 'react';
import { BookOpen, ChevronDown, ChevronUp, Eye, Leaf, Shield, ShieldAlert, AlertTriangle } from 'lucide-react';
import { useTranslation } from '../../i18n/useTranslation.js';
import Card from '../../components/Card.jsx';
import { DISEASE_LIBRARY } from '../../data/diseaseLibrary.js';

const CATEGORIES = [
  'Healthy',
  'Black spot',
  'Downy mildew',
  'Powdery mildew',
  'Grey mould (Botrytis)',
  'Spider mite',
  'Thrips',
];

function PhotoStrip({ photos, label }) {
  const [active, setActive] = useState(0);
  if (!photos || photos.length === 0) return null;
  return (
    <div className="fg-disease-photos">
      <div className="fg-disease-photo-main">
        <img
          src={photos[active]}
          alt={`Reference: ${label} photo ${active + 1}`}
          className="fg-disease-photo-img"
          loading="lazy"
          onError={(e) => { e.currentTarget.style.display = 'none'; }}
        />
      </div>
      {photos.length > 1 && (
        <div className="fg-disease-photo-thumbs">
          {photos.map((src, i) => (
            <button
              key={src}
              type="button"
              className={`fg-disease-thumb${i === active ? ' is-active' : ''}`}
              aria-label={`Photo ${i + 1}`}
              onClick={() => setActive(i)}
            >
              <img src={src} alt="" loading="lazy" onError={(e) => { e.currentTarget.parentElement.style.display = 'none'; }} />
            </button>
          ))}
        </div>
      )}
      <p className="fg-disease-photo-credit">
        📷 Reference image only. Source: Mendeley Rose Leaf Disease Dataset v3 (CC BY 4.0)
      </p>
    </div>
  );
}

function InfoSection({ icon: Icon, title, items, variant }) {
  if (!items || items.length === 0) return null;
  return (
    <div className={`fg-disease-section${variant ? ` fg-disease-section--${variant}` : ''}`}>
      <h4 className="fg-disease-section-title"><Icon size={15} aria-hidden="true" />{title}</h4>
      <ul className="fg-disease-list">
        {items.map((item, i) => <li key={i}>{item}</li>)}
      </ul>
    </div>
  );
}

function DiseaseAccordion({ name, entry }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const displayName = entry.pest || entry.pathogen;
  const isHealthy = name === 'Healthy';

  return (
    <Card className={`fg-disease-accordion${open ? ' is-open' : ''}${isHealthy ? ' fg-disease-accordion--healthy' : ''}`}>
      <button
        type="button"
        className="fg-disease-accordion-header"
        aria-expanded={open}
        onClick={() => setOpen(v => !v)}
      >
        <span className="fg-disease-accordion-name">
          {isHealthy
            ? <span className="fg-disease-healthy-badge">✓ {name}</span>
            : name}
          {displayName && <em className="fg-disease-pathogen-inline"> — {displayName}</em>}
        </span>
        {open ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
      </button>

      {open && (
        <div className="fg-disease-body">
          <PhotoStrip photos={entry.photos} label={name} />

          <InfoSection icon={Eye} title={t('diseaseLibrary.symptoms')} items={entry.symptoms} />
          <InfoSection icon={Leaf} title={t('diseaseLibrary.howToConfirm')} items={entry.howToConfirm} />
          <InfoSection icon={ShieldAlert} title={t('diseaseLibrary.conditions')} items={entry.conditions} />
          <InfoSection icon={Shield} title={t('diseaseLibrary.immediateActions')} items={entry.immediateActions} variant="action" />
          <InfoSection icon={Shield} title={t('diseaseLibrary.prevention')} items={entry.prevention} />

          {entry.whenToCallAgronomist && (
            <div className="fg-disease-section fg-disease-section--warning">
              <h4 className="fg-disease-section-title">
                <AlertTriangle size={15} aria-hidden="true" />
                {t('diseaseLibrary.whenToCall')}
              </h4>
              <p>{entry.whenToCallAgronomist}</p>
            </div>
          )}

          <p className="fg-disease-attribution">{entry.attribution}</p>
        </div>
      )}
    </Card>
  );
}

export default function DiseaseLibrary() {
  const { t } = useTranslation();

  return (
    <main className="fg-page fg-disease-library">
      <header className="fg-page-heading">
        <div>
          <span className="fg-eyebrow">
            <BookOpen size={15} aria-hidden="true" /> {t('diseaseLibrary.workspace')}
          </span>
          <h1>{t('diseaseLibrary.title')}</h1>
          <p>{t('diseaseLibrary.subtitle')}</p>
        </div>
      </header>

      <div className="fg-disease-disclaimer">
        <ShieldAlert size={17} aria-hidden="true" />
        <p>{t('diseaseLibrary.disclaimer')}</p>
      </div>

      <div className="fg-disease-list-grid">
        {CATEGORIES.map((name) => {
          const entry = DISEASE_LIBRARY[name];
          if (!entry) return null;
          return <DiseaseAccordion key={name} name={name} entry={entry} />;
        })}
      </div>

      <footer className="fg-disease-footer">
        <p>
          <strong>{t('diseaseLibrary.photoCredit')}</strong>{' '}
          {t('diseaseLibrary.photoCreditDetail')}
        </p>
      </footer>
    </main>
  );
}

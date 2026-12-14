/**
 * DiseaseAdviceCard
 *
 * Displays reference photos, symptoms, and management advice for a specific
 * disease or pest class. Used in the Check Roses result panel and in the
 * standalone Disease Library page.
 *
 * Photos are from the Mendeley Rose Leaf Disease Dataset v3 (CC BY 4.0).
 * They are reference images only — never presented as user diagnosis outputs.
 */
import { useState } from 'react';
import { AlertTriangle, BookOpen, ChevronDown, ChevronUp, Eye, Leaf, Shield, ShieldAlert } from 'lucide-react';
import Card from './Card.jsx';
import { useTranslation } from '../i18n/useTranslation.js';

function PhotoStrip({ photos, label }) {
  const [active, setActive] = useState(0);
  if (!photos || photos.length === 0) return null;
  return (
    <div className="fg-disease-photos">
      <div className="fg-disease-photo-main">
        <img
          src={photos[active]}
          alt={`Reference photo ${active + 1} of ${label}`}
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
              aria-label={`Reference photo ${i + 1}`}
              onClick={() => setActive(i)}
            >
              <img src={src} alt="" loading="lazy" onError={(e) => { e.currentTarget.parentElement.style.display = 'none'; }} />
            </button>
          ))}
        </div>
      )}
      <p className="fg-disease-photo-credit">
        📷 Reference only — not a diagnosis. Photo: Mendeley Rose Dataset v3 (CC BY 4.0)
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

export default function DiseaseAdviceCard({ entry, initialExpanded = false }) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(initialExpanded);

  if (!entry) return null;

  const displayName = entry.pest || entry.pathogen
    ? `${entry.pest || entry.pathogen}`
    : null;

  return (
    <Card className="fg-disease-advice-card">
      <button
        type="button"
        className="fg-disease-toggle"
        aria-expanded={expanded}
        onClick={() => setExpanded(v => !v)}
      >
        <span className="fg-disease-toggle-label">
          <BookOpen size={16} aria-hidden="true" />
          {t('diseaseLibrary.referenceTitle')}
        </span>
        {expanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
      </button>

      {expanded && (
        <div className="fg-disease-body">
          {displayName && (
            <p className="fg-disease-pathogen"><em>{displayName}</em></p>
          )}

          <PhotoStrip photos={entry.photos} label={entry.key} />

          <InfoSection
            icon={Eye}
            title={t('diseaseLibrary.symptoms')}
            items={entry.symptoms}
          />
          <InfoSection
            icon={Leaf}
            title={t('diseaseLibrary.howToConfirm')}
            items={entry.howToConfirm}
          />
          <InfoSection
            icon={ShieldAlert}
            title={t('diseaseLibrary.conditions')}
            items={entry.conditions}
          />
          <InfoSection
            icon={Shield}
            title={t('diseaseLibrary.immediateActions')}
            items={entry.immediateActions}
            variant="action"
          />
          <InfoSection
            icon={Shield}
            title={t('diseaseLibrary.prevention')}
            items={entry.prevention}
          />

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

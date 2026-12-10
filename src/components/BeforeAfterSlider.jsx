import { useState } from 'react';
import { useTranslation } from '../i18n/useTranslation.js';

/** Interactive before/after photo comparison slider between first and latest check-in. */
export default function BeforeAfterSlider({
  beforeUrl,
  afterUrl,
  beforeDate,
  afterDate,
}) {
  const { t } = useTranslation();
  const [position, setPosition] = useState(50);

  if (!beforeUrl || !afterUrl) return null;

  return (
    <div className="fg-compare-wrapper">
      <div className="fg-compare-frame">
        <img
          src={afterUrl}
          alt={t('recovery.detail.latestPhotoAlt')}
          className="fg-compare-img"
        />
        <div
          className="fg-compare-before-layer"
          style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}
        >
          <img
            src={beforeUrl}
            alt={t('recovery.detail.firstPhotoAlt')}
            className="fg-compare-img"
          />
        </div>
        <div
          className="fg-compare-divider"
          style={{ left: `${position}%` }}
          aria-hidden="true"
        >
          <span className="fg-compare-handle">↔</span>
        </div>
        <span className="fg-compare-tag fg-compare-tag-left">
          {t('recovery.detail.firstPhoto')}
          {beforeDate ? ` · ${new Date(beforeDate).toLocaleDateString()}` : ''}
        </span>
        <span className="fg-compare-tag fg-compare-tag-right">
          {t('recovery.detail.latestPhoto')}
          {afterDate ? ` · ${new Date(afterDate).toLocaleDateString()}` : ''}
        </span>
      </div>
      <label className="fg-compare-slider-label">
        <span>{t('recovery.detail.compareSliderLabel')}</span>
        <input
          type="range"
          min="0"
          max="100"
          value={position}
          onChange={(event) => setPosition(Number(event.target.value))}
          aria-label={t('recovery.detail.compareSliderAria')}
        />
      </label>
    </div>
  );
}

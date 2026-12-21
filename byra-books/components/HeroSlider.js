'use client';
import { useEffect, useRef, useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { useSettings } from '@/lib/useSettings';
import { pickLang } from '@/lib/siteConfig';
import SmartLink from '@/components/SmartLink';
import { IconArrowLeft, IconArrowRight, IconBook } from '@/components/Icons';

/** Kumpulan cover (1–4) ala tumpukan buku. */
export function CoverCollage({ images, alt = '' }) {
  const list = images.slice(0, 4);
  if (list.length === 0) {
    return (
      <div className="collage collage-empty" aria-hidden>
        <IconBook width={56} height={56} />
      </div>
    );
  }
  return (
    <div className={`collage collage-${list.length}`}>
      {list.map((src, i) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={`${src.slice(-40)}-${i}`} src={src} alt={alt} className={`collage-item ci-${i + 1}`} loading={i === 0 ? 'eager' : 'lazy'} />
      ))}
    </div>
  );
}

/**
 * slides: hasil parseSlides()
 * autoBooks: { best: [], preorder: [], new: [] } untuk slide otomatis
 */
export default function HeroSlider({ slides, autoBooks }) {
  const { lang } = useI18n();
  const s = useSettings();
  const store = s.store_name || 'Byra Books';
  const visible = slides.filter((sl) => sl.visible !== false);
  const [index, setIndex] = useState(0);
  const paused = useRef(false);
  const count = visible.length;

  useEffect(() => { if (index >= count) setIndex(0); }, [count, index]);

  useEffect(() => {
    if (count < 2) return undefined;
    const id = setInterval(() => { if (!paused.current) setIndex((i) => (i + 1) % count); }, 6000);
    return () => clearInterval(id);
  }, [count]);

  if (count === 0) return null;

  const imagesFor = (sl) => {
    if (sl.source === 'upload') return sl.images || [];
    return (autoBooks[sl.source] || []).map((b) => b.cover_url).filter(Boolean).slice(0, 4);
  };
  const go = (d) => setIndex((i) => (i + d + count) % count);
  const fill = (txt) => String(txt || '').replaceAll('{store}', store);

  return (
    <section
      className="hero-slider"
      onMouseEnter={() => { paused.current = true; }}
      onMouseLeave={() => { paused.current = false; }}
      aria-roledescription="carousel"
    >
      <div className="hs-track">
        {visible.map((sl, i) => {
          const title = fill(pickLang(sl, 'title', lang));
          const subtitle = fill(pickLang(sl, 'subtitle', lang));
          const button = pickLang(sl, 'button', lang);
          return (
            <div
              key={sl.id}
              className={`hs-slide ${i === index ? 'on' : ''}`}
              aria-hidden={i !== index}
              role="group"
              aria-label={`${i + 1} / ${count}`}
            >
              <div className="container hs-grid">
                <div className="hs-copy">
                  {title && <h1 className="hs-title">{title}</h1>}
                  {subtitle && <p className="hs-sub">{subtitle}</p>}
                  {button && (
                    <SmartLink link={sl.link} className="btn btn-primary btn-lg hs-btn" tabIndex={i === index ? 0 : -1}>
                      {button} <IconArrowRight width={18} height={18} />
                    </SmartLink>
                  )}
                </div>
                <div className="hs-visual">
                  <CoverCollage images={imagesFor(sl)} alt={title} />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {count > 1 && (
        <>
          <button type="button" className="hs-arrow prev" onClick={() => go(-1)} aria-label="Sebelumnya">
            <IconArrowLeft width={18} height={18} />
          </button>
          <button type="button" className="hs-arrow next" onClick={() => go(1)} aria-label="Berikutnya">
            <IconArrowRight width={18} height={18} />
          </button>
          <div className="hs-dots">
            {visible.map((sl, i) => (
              <button
                key={sl.id}
                type="button"
                className={i === index ? 'on' : ''}
                onClick={() => setIndex(i)}
                aria-label={`Slide ${i + 1}`}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
}

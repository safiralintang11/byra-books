'use client';
import { useEffect, useState } from 'react';
import { eventState, sortBatches, STATE_LABEL } from '@/lib/batch';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useSettings } from '@/lib/useSettings';
import { useI18n } from '@/lib/i18n';
import { tanggal } from '@/lib/format';
import { parseHomeLayout } from '@/lib/homeLayout';
import { parseSlides, parseShortcuts, pickLang } from '@/lib/siteConfig';
import BookCard from '@/components/BookCard';
import Reveal from '@/components/Reveal';
import HeroSlider from '@/components/HeroSlider';
import SmartLink, { useWaHref } from '@/components/SmartLink';
import { SHORTCUT_ICON_MAP } from '@/components/shortcutIcons';
import { IconArrowRight, IconBook, IconWhatsApp, IconHeart } from '@/components/Icons';

function SectionHead({ title, subtitle, href, linkLabel }) {
  if (!title && !subtitle) return null;
  return (
    <div className="section-head">
      <div>
        {title && <h2>{title}</h2>}
        {subtitle && <p className="sub">{subtitle}</p>}
      </div>
      {href && (
        <Link href={href} className="section-link">
          {linkLabel} <IconArrowRight width={16} height={16} />
        </Link>
      )}
    </div>
  );
}

export default function Home() {
  const s = useSettings();
  const { t, lang } = useI18n();
  const wa = useWaHref();
  const [events, setEvents] = useState([]);
  const [data, setData] = useState({ new: [], best: [], ready: [], preorder: [] });
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    (async () => {
      const base = () => supabase.from('books').select('*').eq('is_active', true);
      const [ev, baru, best, ready, po] = await Promise.all([
        supabase.from('events').select('*').eq('is_active', true).order('starts_on', { ascending: true }),
        base().order('created_at', { ascending: false }).limit(12),
        base().order('sold_count', { ascending: false }).limit(6),
        base().eq('status', 'ready').gt('stock', 0).order('created_at', { ascending: false }).limit(6),
        base().eq('status', 'preorder').order('created_at', { ascending: false }).limit(6),
      ]);
      setEvents(sortBatches((ev.data || []).filter((e) => eventState(e) !== 'closed')));
      const newest = baru.data || [];
      setData({
        new: newest.filter((b) => b.is_new).slice(0, 6),
        newest,
        best: (best.data || []).filter((b) => b.sold_count > 0),
        ready: ready.data || [],
        preorder: po.data || [],
      });
      setLoaded(true);
    })();
  }, []);

  const store = s.store_name || 'Byra Books';
  const announcement = (lang === 'en' ? s.announcement_en : s.announcement_id) || s.announcement || '';
  const layout = parseHomeLayout(s.home_layout).filter((sec) => sec.visible !== false);
  const slides = parseSlides(s.hero_slides);
  const shortcuts = parseShortcuts(s.shortcuts).filter((x) => x.visible !== false);
  const text = (sec, base) => pickLang(sec, base, lang).replaceAll('{store}', store);
  const hasBooks = data.newest?.length > 0;

  const renderSection = (sec) => {
    if (sec.id === 'hero') {
      // slide otomatis "buku terbaru" memakai buku terbaru apa pun bila belum ada yang dicentang Baru
      const autoBooks = { best: data.best.length ? data.best : data.newest || [], preorder: data.preorder, new: data.newest || [] };
      return <HeroSlider key="hero" slides={slides} autoBooks={autoBooks} />;
    }

    if (sec.id === 'shortcuts') {
      if (!shortcuts.length) return null;
      return (
        <Reveal as="section" className="section" key="shortcuts">
          <div className="container">
            <SectionHead title={text(sec, 'title')} subtitle={text(sec, 'subtitle')} />
            <div className="shortcut-grid">
              {shortcuts.map((sc) => {
                const Icon = SHORTCUT_ICON_MAP[sc.icon] || IconHeart;
                return (
                  <SmartLink key={sc.id} link={sc.link} className="shortcut">
                    <span className="shortcut-circle"><Icon width={34} height={34} /></span>
                    <span className="shortcut-label">{pickLang(sc, 'label', lang)}</span>
                  </SmartLink>
                );
              })}
            </div>
          </div>
        </Reveal>
      );
    }

    if (sec.id === 'events') {
      if (events.length === 0) return null;
      return (
        <Reveal as="section" className="section" key="events">
          <div className="container">
            <SectionHead title={text(sec, 'title')} subtitle={text(sec, 'subtitle')} />
            <div className="batch-list single">
              {events.map((e) => {
                const st = eventState(e);
                return (
                  <Link key={e.id} href={`/katalog?event=${e.id}`} className="batch-card">
                    <div>
                      <h3>{e.title}</h3>
                      <div className="batch-meta">
                        {e.batch ? <>{t('batch.label')}: <b>{e.batch}</b></> : e.kind}
                        {(e.starts_on || e.ends_on) && ' · '}
                        {e.starts_on && tanggal(e.starts_on, lang)} {e.ends_on && `– ${tanggal(e.ends_on, lang)}`}
                      </div>
                      {e.description && <p>{e.description}</p>}
                    </div>
                    <span className={`batch-status ${st}`}>{STATE_LABEL[st]}</span>
                  </Link>
                );
              })}
            </div>
            <div className="center" style={{ marginTop: 18 }}>
              <Link href="/batch" className="section-link">{t('batch.historyLink')} →</Link>
            </div>
          </div>
        </Reveal>
      );
    }

    const rows = {
      new: { books: data.new, href: '/katalog?label=baru' },
      best: { books: data.best, href: '/katalog?sort=terlaris' },
      ready: { books: data.ready, href: '/katalog?status=ready' },
      preorder: { books: data.preorder, href: '/katalog?status=preorder' },
    };
    if (rows[sec.id]) {
      const row = rows[sec.id];
      if (!row.books.length) return null;
      return (
        <Reveal as="section" className="section" key={sec.id}>
          <div className="container">
            <SectionHead title={text(sec, 'title')} subtitle={text(sec, 'subtitle')} href={row.href} linkLabel={t('common.viewAll')} />
            <div className="grid grid-books">
              {row.books.map((b) => <BookCard key={b.id} book={b} />)}
            </div>
          </div>
        </Reveal>
      );
    }

    if (sec.id === 'cta') {
      return (
        <Reveal as="section" className="section" key="cta">
          <div className="container">
            <div className="cta-band">
              <div>
                <h2>{text(sec, 'title')}</h2>
                <p>{text(sec, 'subtitle')}</p>
              </div>
              <div className="row">
                {wa ? (
                  <a className="btn btn-pink btn-lg" href={wa} target="_blank" rel="noreferrer">
                    <IconWhatsApp width={18} height={18} /> {t('home.cta.chat')}
                  </a>
                ) : (
                  <Link className="btn btn-pink btn-lg" href="/katalog">{t('home.cta.shop')}</Link>
                )}
              </div>
            </div>
          </div>
        </Reveal>
      );
    }
    return null;
  };

  return (
    <>
      {announcement && <div className="announce">{announcement}</div>}
      {layout.map(renderSection)}
      {loaded && !hasBooks && (
        <section className="section">
          <div className="container">
            <div className="empty-state">
              <div className="icon"><IconBook width={30} height={30} /></div>
              <h3>{t('home.empty.title')}</h3>
              <p className="muted">{t('home.empty.body')}</p>
              <Link href="/katalog" className="btn btn-ghost">{t('home.empty.cta')}</Link>
            </div>
          </div>
        </section>
      )}
    </>
  );
}

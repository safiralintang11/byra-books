'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useCart } from '@/lib/cart';
import { IconCart, IconHeart, IconMenu, IconX, IconWhatsApp } from '@/components/Icons';
import { useSettings } from '@/lib/useSettings';
import { useI18n } from '@/lib/i18n';
import { parseNav, pickLang, isOn } from '@/lib/siteConfig';
import LanguageToggle from '@/components/LanguageToggle';
import SmartLink, { useWaHref } from '@/components/SmartLink';

export function StoreLogo({ variant = 'dark', className = '' }) {
  const s = useSettings();
  const store = s.store_name || 'Byra Books';
  const custom = variant === 'light' ? (s.logo_footer_url || '') : (s.logo_url || '');
  const src = custom || (variant === 'light' ? '/brand/logo-white.png' : '/brand/logo-navy.png');
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={store} className={className} />;
}

export default function Header() {
  const path = usePathname();
  const search = useSearchParams();
  const { count, wish } = useCart();
  const s = useSettings();
  const { t, lang } = useI18n();
  const wa = useWaHref();
  const [open, setOpen] = useState(false);

  useEffect(() => { setOpen(false); }, [path, search]);

  useEffect(() => {
    if (open) {
      document.body.style.overflow = 'hidden';
      return () => { document.body.style.overflow = ''; };
    }
    return undefined;
  }, [open]);

  if (path.startsWith('/byras')) return null;

  const nav = parseNav(s.nav_menu).filter((n) => n.visible !== false);
  const showLang = isOn(s.show_lang_toggle, true);
  const qs = search.toString();
  const here = qs ? `${path}?${qs}` : path;
  const isActive = (link) => {
    const v = String(link || '');
    if (!v.startsWith('/')) return false;
    return v.includes('?') ? here === v : path === v && (v !== '/katalog' || !qs);
  };

  return (
    <>
      <header className="site-header">
        <div className="container header-inner">
          <Link href="/" className="brand" aria-label={s.store_name || 'Byra Books'}>
            <StoreLogo />
          </Link>

          <nav className="nav" aria-label="Main navigation">
            {nav.map((n) => (
              <SmartLink key={n.id} link={n.link} className={`nav-link ${isActive(n.link) ? 'active' : ''}`}>
                {pickLang(n, 'label', lang)}
              </SmartLink>
            ))}
          </nav>

          <div className="nav-actions">
            {showLang && <LanguageToggle className="nav-lang" />}
            <Link href="/wishlist" className="icon-btn" aria-label={t('nav.wishlist')} title={t('nav.wishlist')}>
              <IconHeart />
              {wish.length > 0 && <span className="dot" key={wish.length}>{wish.length}</span>}
            </Link>
            <Link href="/keranjang" className="cart-btn">
              <IconCart width={18} height={18} />
              <span>{t('nav.cart')}</span>
              {count > 0 && <span className="count" key={count}>{count}</span>}
            </Link>
            <button
              type="button"
              className="icon-btn menu-toggle"
              onClick={() => setOpen(true)}
              aria-label={t('nav.openMenu')}
              aria-expanded={open}
            >
              <IconMenu />
            </button>
          </div>
        </div>
      </header>

      <div className={`mobile-drawer ${open ? 'open' : ''}`} aria-hidden={!open}>
        <div className="scrim" onClick={() => setOpen(false)} />
        <aside className="panel" role="dialog" aria-label={t('nav.menu')}>
          <div className="drawer-head">
            <StoreLogo />
            <div className="row" style={{ gap: 8 }}>
              {showLang && <LanguageToggle />}
              <button type="button" className="icon-btn" onClick={() => setOpen(false)} aria-label={t('nav.closeMenu')}>
                <IconX />
              </button>
            </div>
          </div>
          <nav className="drawer-nav">
            {nav.map((n) => (
              <SmartLink key={n.id} link={n.link} className={isActive(n.link) ? 'active' : ''}>
                {pickLang(n, 'label', lang)}
              </SmartLink>
            ))}
            <Link href="/wishlist" className={path === '/wishlist' ? 'active' : ''}>
              {t('nav.wishlist')} {wish.length > 0 ? `(${wish.length})` : ''}
            </Link>
            <Link href="/keranjang" className={path === '/keranjang' ? 'active' : ''}>
              {t('nav.cart')} {count > 0 ? `(${count})` : ''}
            </Link>
          </nav>
          {wa && (
            <div className="drawer-foot">
              <a href={wa} target="_blank" rel="noreferrer" className="btn btn-block">
                <IconWhatsApp width={17} height={17} /> {t('nav.chatAdmin')}
              </a>
            </div>
          )}
        </aside>
      </div>
    </>
  );
}

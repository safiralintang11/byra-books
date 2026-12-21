'use client';
import { usePathname } from 'next/navigation';
import { useSettings } from '@/lib/useSettings';
import { useI18n } from '@/lib/i18n';
import { parseFooterLinks, pickLang, isOn, FOOTER_TEXT_DEFAULTS } from '@/lib/siteConfig';
import { IconWhatsApp, IconInstagram, IconMapPin, IconBook, IconTiktok, IconCart } from '@/components/Icons';
import SmartLink, { useWaHref } from '@/components/SmartLink';
import { StoreLogo } from '@/components/Header';

export default function Footer() {
  const path = usePathname();
  const s = useSettings();
  const { t, lang } = useI18n();
  const wa = useWaHref();
  if (path.startsWith('/byras')) return null;

  const year = new Date().getFullYear();
  const store = s.store_name || 'Byra Books';
  const dark = (s.footer_style || 'dark') === 'dark';
  const links = parseFooterLinks(s.footer_links).filter((l) => l.visible !== false);
  const about = pickLang(s, 'footer_about', lang) || pickLang(FOOTER_TEXT_DEFAULTS, 'footer_about', lang);
  const hours = s.footer_hours ?? FOOTER_TEXT_DEFAULTS.footer_hours;
  const address = s.footer_address || '';
  const copyright = (s.footer_copyright || `© ${year} ${store}. ${t('footer.rights')}`).replaceAll('{year}', year).replaceAll('{store}', store);

  const socials = [
    s.instagram_url && { href: s.instagram_url, label: 'Instagram', Icon: IconInstagram },
    s.tiktok_url && { href: s.tiktok_url, label: 'TikTok', Icon: IconTiktok },
    s.shopee_url && { href: s.shopee_url, label: 'Shopee', Icon: IconCart },
    wa && { href: wa, label: 'WhatsApp', Icon: IconWhatsApp },
  ].filter(Boolean);

  return (
    <>
      <footer className={`site-footer ${dark ? '' : 'light'}`}>
        <div className="container">
          <div className="footer-grid">
            <div className="footer-brand">
              <StoreLogo variant={dark ? 'light' : 'dark'} />
              {about && <p>{about}</p>}
              {socials.length > 0 && (
                <div className="footer-social">
                  {socials.map(({ href, label, Icon }) => (
                    <a key={label} href={href} target="_blank" rel="noreferrer" aria-label={label} title={label}>
                      <Icon />
                    </a>
                  ))}
                </div>
              )}
            </div>

            {links.length > 0 && (
              <div className="footer-col">
                <h4>{t('footer.quickLinks')}</h4>
                {links.map((l) => (
                  <SmartLink key={l.id} link={l.link}>{pickLang(l, 'label', lang)}</SmartLink>
                ))}
              </div>
            )}

            <div className="footer-col">
              <h4>{t('footer.contact')}</h4>
              {wa && <a href={wa} target="_blank" rel="noreferrer">{t('footer.wa')}</a>}
              {address && (
                <span className="footer-info"><IconMapPin width={15} height={15} /> {address}</span>
              )}
              {hours && (
                <span className="footer-info"><IconBook width={15} height={15} /> {hours}</span>
              )}
            </div>
          </div>

          <div className="footer-bottom">
            <span>{copyright}</span>
          </div>
        </div>
      </footer>

      {wa && isOn(s.show_wa_float, true) && (
        <a className="wa-float" href={wa} target="_blank" rel="noreferrer" aria-label={t('nav.chatAdmin')}>
          <IconWhatsApp width={18} height={18} />
          <span>{s.wa_float_label || t('nav.chatAdmin')}</span>
        </a>
      )}
    </>
  );
}

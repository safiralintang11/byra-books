'use client';
import Link from 'next/link';
import { useSettings } from '@/lib/useSettings';
import { useI18n } from '@/lib/i18n';
import { waLink, hasWa } from '@/lib/format';

/** Pesan pembuka WhatsApp: bisa diubah admin, default dari kamus bahasa. */
export function useWaHref() {
  const s = useSettings();
  const { t, lang } = useI18n();
  if (!hasWa(s.wa_number)) return '';
  const msg = (lang === 'en' ? s.wa_message_en : s.wa_message_id) || t('wa.general');
  return waLink(s.wa_number, msg);
}

/**
 * Link yang diisi admin. Nilai khusus:
 *   "wa"    → chat WhatsApp admin
 *   "group" → link grup order
 *   http(s)://… → buka di tab baru
 *   /halaman  → halaman di website ini
 */
export function useResolveLink() {
  const s = useSettings();
  const wa = useWaHref();
  return (link) => {
    const v = String(link || '').trim();
    if (!v) return null;
    if (v === 'wa') return wa ? { href: wa, external: true } : null;
    if (v === 'group') return s.join_group_url ? { href: s.join_group_url, external: true } : null;
    if (/^(https?:|mailto:|tel:)/i.test(v)) return { href: v, external: true };
    return { href: v.startsWith('/') || v.startsWith('#') ? v : `/${v}`, external: false };
  };
}

export default function SmartLink({ link, children, hideIfEmpty = true, ...rest }) {
  const resolve = useResolveLink();
  const r = resolve(link);
  if (!r) return hideIfEmpty ? null : <span {...rest}>{children}</span>;
  if (r.external) return <a href={r.href} target="_blank" rel="noreferrer" {...rest}>{children}</a>;
  return <Link href={r.href} {...rest}>{children}</Link>;
}

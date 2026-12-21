'use client';
import { useEffect, useMemo } from 'react';
import { useSettings } from '@/lib/useSettings';
import { themeToCss } from '@/lib/siteConfig';

export const THEME_CACHE_KEY = 'byra-theme-css';

// Menerapkan warna & font pilihan admin ke seluruh website.
// CSS terakhir disimpan di localStorage supaya kunjungan berikutnya tidak "berkedip" ke warna default.
export default function ThemeStyle() {
  const s = useSettings();
  const loaded = Object.keys(s).length > 0;
  const css = useMemo(() => (loaded ? themeToCss(s.theme) : ''), [loaded, s.theme]);

  useEffect(() => {
    if (!css) return;
    try { localStorage.setItem(THEME_CACHE_KEY, css); } catch { /* abaikan */ }
    document.getElementById('byra-theme-cache')?.remove();
  }, [css]);

  if (!css) return null;
  return <style id="byra-theme">{css}</style>;
}

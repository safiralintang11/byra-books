'use client';
import { CartProvider } from '@/lib/cart';
import { LanguageProvider } from '@/lib/i18n';
import { SettingsProvider } from '@/lib/useSettings';
import ThemeStyle from '@/components/ThemeStyle';

export default function Providers({ children }) {
  return (
    <SettingsProvider>
      <ThemeStyle />
      <LanguageProvider>
        <CartProvider>{children}</CartProvider>
      </LanguageProvider>
    </SettingsProvider>
  );
}

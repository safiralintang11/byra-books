import './globals.css';
import { Suspense } from 'react';
import { Nunito, Fredoka, Playfair_Display, Quicksand } from 'next/font/google';
import Providers from '@/components/Providers';
import Header from '@/components/Header';
import Footer from '@/components/Footer';

// Font yang bisa dipilih admin (Tampilan Website → Warna & Logo). Hanya yang default di-preload.
const nunito = Nunito({ subsets: ['latin'], variable: '--ff-nunito', display: 'swap' });
const fredoka = Fredoka({ subsets: ['latin'], variable: '--ff-fredoka', display: 'swap' });
const playfair = Playfair_Display({ subsets: ['latin'], variable: '--ff-playfair', display: 'swap', preload: false });
const quicksand = Quicksand({ subsets: ['latin'], variable: '--ff-quicksand', display: 'swap', preload: false });

export const metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL ||
      (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'http://localhost:3000')
  ),
  title: { default: 'Byra Books | Toko Buku Baru & Impor', template: '%s | Byra Books' },
  description:
    'Byra Books — toko buku online: buku baru, buku impor, pre-order, dan event buku. Pesan mudah, lacak pesanan transparan.',
  applicationName: 'Byra Books',
  keywords: ['toko buku online', 'buku impor', 'buku baru', 'pre-order buku', 'byra books'],
  openGraph: {
    title: 'Byra Books',
    description: 'Toko buku online: buku baru, buku impor, pre-order, dan event buku.',
    type: 'website',
    locale: 'id_ID',
    siteName: 'Byra Books',
    images: [{ url: '/brand/banner.jpg', width: 1600, height: 422, alt: 'Byra Books' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Byra Books',
    description: 'Toko buku online: buku baru, buku impor, pre-order, dan event buku.',
    images: ['/brand/banner.jpg'],
  },
};

export const viewport = {
  themeColor: '#2a4a70',
};

export default function RootLayout({ children }) {
  return (
    <html lang="id">
      <head>
        {/* Terapkan tema terakhir dari cache sebelum halaman tampil (hindari kedip warna) */}
        <script
          dangerouslySetInnerHTML={{
            __html: "try{var c=localStorage.getItem('byra-theme-css');if(c){var s=document.createElement('style');s.id='byra-theme-cache';s.textContent=c;document.head.appendChild(s)}}catch(e){}",
          }}
        />
      </head>
      <body className={`${nunito.variable} ${fredoka.variable} ${playfair.variable} ${quicksand.variable}`}>
        <Providers>
          <Suspense fallback={null}>
            <Header />
          </Suspense>
          <main>{children}</main>
          <Footer />
        </Providers>
        {/* Google Analytics: ganti G-XXXXXXX lalu hapus komentar ini
        <script async src="https://www.googletagmanager.com/gtag/js?id=G-XXXXXXX" />
        <script dangerouslySetInnerHTML={{ __html: "window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','G-XXXXXXX');" }} />
        */}
      </body>
    </html>
  );
}

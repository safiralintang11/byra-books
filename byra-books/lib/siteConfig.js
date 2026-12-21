// ─────────────────────────────────────────────────────────────────────────────
// Pengaturan tampilan website yang bisa diubah admin (menu Tampilan Website).
// Semua disimpan di tabel `settings` (key → value teks/JSON), jadi tidak perlu
// migrasi database. File ini berisi nilai default + fungsi baca/tulis.
// ─────────────────────────────────────────────────────────────────────────────

const parseJson = (raw, fallback) => {
  if (raw == null || raw === '') return fallback;
  try {
    const v = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return v ?? fallback;
  } catch {
    return fallback;
  }
};

export const newId = (prefix = 'x') => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

// ── Tema warna & font ───────────────────────────────────────────────────────
export const FONT_OPTIONS = [
  { id: 'fredoka', label: 'Fredoka — bulat & ceria', css: 'var(--ff-fredoka)' },
  { id: 'playfair', label: 'Playfair — elegan klasik', css: 'var(--ff-playfair)' },
  { id: 'nunito', label: 'Nunito — sederhana & bersih', css: 'var(--ff-nunito)' },
  { id: 'quicksand', label: 'Quicksand — lembut & modern', css: 'var(--ff-quicksand)' },
];

export const DEFAULT_THEME = {
  primary: '#2a4a70',
  accent: '#f2a7bc',
  background: '#fdf8f2',
  font_head: 'fredoka',
};

export const THEME_PRESETS = [
  { name: 'Byra (navy & pink)', primary: '#2a4a70', accent: '#f2a7bc', background: '#fdf8f2', font_head: 'fredoka' },
  { name: 'Blossom (plum & pink)', primary: '#7a2e55', accent: '#f4a6c0', background: '#fdf1f5', font_head: 'playfair' },
  { name: 'Honey (cokelat & kuning)', primary: '#6b4a3a', accent: '#e8b04b', background: '#fffaf0', font_head: 'playfair' },
  { name: 'Sage (hijau lembut)', primary: '#3f6b55', accent: '#b8d8a8', background: '#f6faf3', font_head: 'quicksand' },
  { name: 'Lavender', primary: '#4b3f8a', accent: '#c7b8f5', background: '#f8f6ff', font_head: 'quicksand' },
  { name: 'Monokrom', primary: '#222222', accent: '#d9d9d9', background: '#ffffff', font_head: 'nunito' },
];

const HEX = /^#[0-9a-f]{6}$/i;
export function parseTheme(raw) {
  const t = { ...DEFAULT_THEME, ...parseJson(raw, {}) };
  ['primary', 'accent', 'background'].forEach((k) => { if (!HEX.test(t[k] || '')) t[k] = DEFAULT_THEME[k]; });
  if (!FONT_OPTIONS.some((f) => f.id === t.font_head)) t.font_head = DEFAULT_THEME.font_head;
  return t;
}

// campur warna hex: mix(a, b, w) → w = porsi b (0..1)
function mix(a, b, w) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return `#${pa.map((v, i) => Math.round(v + (pb[i] - v) * w).toString(16).padStart(2, '0')).join('')}`;
}
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ');
const luminance = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** Ubah tema menjadi CSS variables (menimpa palet default di globals.css). */
export function themeToCss(theme) {
  const t = parseTheme(theme);
  const p = t.primary;
  const a = t.accent;
  const font = FONT_OPTIONS.find((f) => f.id === t.font_head) || FONT_OPTIONS[0];
  const vars = {
    '--navy': p,
    '--navy-deep': mix(p, '#000000', 0.28),
    '--steel': mix(p, '#ffffff', 0.22),
    '--ink': mix(p, '#000000', 0.35),
    '--muted': mix(mix(p, '#808080', 0.6), '#ffffff', 0.1),
    '--sky': mix(p, '#ffffff', 0.5),
    '--sky-deep': mix(p, '#ffffff', 0.18),
    '--sky-soft': mix(p, '#ffffff', 0.84),
    '--sky-mist': mix(p, '#ffffff', 0.93),
    '--line': mix(p, '#ffffff', 0.89),
    '--line-strong': mix(p, '#ffffff', 0.8),
    '--pink': a,
    '--pink-deep': mix(a, '#000000', 0.14),
    '--pink-soft': mix(a, '#ffffff', 0.78),
    '--cream': t.background,
    '--primary-rgb': rgb(p),
    '--accent-rgb': rgb(a),
    '--on-accent': luminance(a) > 0.6 ? mix(p, '#000000', 0.3) : '#ffffff',
  };
  return `html:root{${Object.entries(vars).map(([k, v]) => `${k}:${v}`).join(';')}}html body{--font-head:${font.css}}`;
}

// ── Banner / slide atas beranda ─────────────────────────────────────────────
// source: 'best' (cover buku terlaris otomatis), 'preorder' (cover buku PO terbaru),
//         'new' (cover buku terbaru), 'upload' (gambar yang diupload admin)
export const SLIDE_SOURCES = [
  { id: 'best', label: 'Otomatis: cover buku terlaris' },
  { id: 'preorder', label: 'Otomatis: cover buku pre-order terbaru' },
  { id: 'new', label: 'Otomatis: cover buku terbaru' },
  { id: 'upload', label: 'Gambar yang saya upload sendiri' },
];

export const DEFAULT_SLIDES = [
  {
    id: 'slide-best',
    visible: true,
    source: 'best',
    images: [],
    title_id: 'Best Seller',
    title_en: 'Best Sellers',
    subtitle_id: 'Buku yang paling banyak dipesan pembaca kami.',
    subtitle_en: 'The books our readers order the most.',
    button_id: 'Lihat buku',
    button_en: 'Shop now',
    link: '/katalog?sort=terlaris',
  },
  {
    id: 'slide-po',
    visible: true,
    source: 'preorder',
    images: [],
    title_id: 'Pre-Order',
    title_en: 'Pre-Order',
    subtitle_id: 'Amankan judul incaranmu sebelum PO ditutup.',
    subtitle_en: 'Secure the titles you want before the PO closes.',
    button_id: 'Ikut PO',
    button_en: 'Join the PO',
    link: '/katalog?status=preorder',
  },
  {
    id: 'slide-ready',
    visible: true,
    source: 'new',
    images: [],
    title_id: 'Ready Stock',
    title_en: 'Ready Stock',
    subtitle_id: 'Siap kirim, tidak perlu menunggu.',
    subtitle_en: 'Ready to ship, no waiting.',
    button_id: 'Belanja sekarang',
    button_en: 'Shop now',
    link: '/katalog?status=ready',
  },
];

export const newSlide = () => ({
  id: newId('slide'), visible: true, source: 'upload', images: [],
  title_id: 'Judul baru', title_en: 'New title', subtitle_id: '', subtitle_en: '',
  button_id: 'Lihat', button_en: 'View', link: '/katalog',
});

export function parseSlides(raw) {
  const saved = parseJson(raw, null);
  if (!Array.isArray(saved)) return DEFAULT_SLIDES.map((s) => ({ ...s, images: [] }));
  return saved.filter(Boolean).map((s) => ({
    ...newSlide(),
    ...s,
    images: Array.isArray(s.images) ? s.images.filter(Boolean).slice(0, 4) : [],
    source: SLIDE_SOURCES.some((x) => x.id === s.source) ? s.source : 'upload',
  }));
}

// ── Tombol pintasan bulat (Cara order, Katalog, Lacak, Chat) ────────────────
export const SHORTCUT_ICONS = [
  { id: 'help', label: 'Tanda tanya (bantuan)' },
  { id: 'book', label: 'Buku' },
  { id: 'box', label: 'Paket' },
  { id: 'chat', label: 'Chat / WhatsApp' },
  { id: 'users', label: 'Komunitas' },
  { id: 'tag', label: 'Label / PO' },
  { id: 'calculator', label: 'Kalkulator' },
  { id: 'heart', label: 'Hati' },
  { id: 'truck', label: 'Truk / impor' },
];

// link khusus: "wa" = chat WhatsApp admin, "group" = link grup order
export const DEFAULT_SHORTCUTS = [
  { id: 'sc-order', visible: true, icon: 'help', label_id: 'Cara Order', label_en: 'How to Order', link: '/tentang#order' },
  { id: 'sc-catalog', visible: true, icon: 'book', label_id: 'Katalog', label_en: 'Catalogue', link: '/katalog' },
  { id: 'sc-track', visible: true, icon: 'box', label_id: 'Lacak Pesanan', label_en: 'Order Tracker', link: '/pesanan' },
  { id: 'sc-chat', visible: true, icon: 'chat', label_id: 'Chat Admin', label_en: 'Chat Admin', link: 'wa' },
];

export const newShortcut = () => ({ id: newId('sc'), visible: true, icon: 'heart', label_id: 'Pintasan', label_en: 'Shortcut', link: '/katalog' });

export function parseShortcuts(raw) {
  const saved = parseJson(raw, null);
  if (!Array.isArray(saved)) return DEFAULT_SHORTCUTS.map((s) => ({ ...s }));
  return saved.filter(Boolean).map((s) => ({ ...newShortcut(), ...s }));
}

// ── Menu header ─────────────────────────────────────────────────────────────
export const DEFAULT_NAV = [
  { id: 'nav-home', visible: true, label_id: 'Beranda', label_en: 'Home', link: '/' },
  { id: 'nav-catalog', visible: true, label_id: 'Katalog', label_en: 'Catalogue', link: '/katalog' },
  { id: 'nav-po', visible: true, label_id: 'Pre-Order', label_en: 'Pre-Order', link: '/katalog?status=preorder' },
  { id: 'nav-batch', visible: true, label_id: 'Riwayat PO', label_en: 'PO History', link: '/batch' },
  { id: 'nav-track', visible: true, label_id: 'Lacak Pesanan', label_en: 'Track Order', link: '/pesanan' },
  { id: 'nav-about', visible: true, label_id: 'Tentang', label_en: 'About', link: '/tentang' },
];
export const newNavItem = () => ({ id: newId('nav'), visible: true, label_id: 'Menu baru', label_en: 'New menu', link: '/' });

export function parseNav(raw) {
  const saved = parseJson(raw, null);
  if (!Array.isArray(saved)) return DEFAULT_NAV.map((s) => ({ ...s }));
  return saved.filter(Boolean).map((s) => ({ ...newNavItem(), ...s }));
}

// ── Footer ──────────────────────────────────────────────────────────────────
export const DEFAULT_FOOTER_LINKS = [
  { id: 'fl-catalog', visible: true, label_id: 'Katalog', label_en: 'Shop Catalogue', link: '/katalog' },
  { id: 'fl-track', visible: true, label_id: 'Lacak Pesanan', label_en: 'Track Order', link: '/pesanan' },
  { id: 'fl-order', visible: true, label_id: 'Cara Order', label_en: 'How to Order', link: '/tentang#order' },
  { id: 'fl-about', visible: true, label_id: 'Tentang Kami', label_en: 'About Us', link: '/tentang' },
];
export const parseFooterLinks = (raw) => {
  const saved = parseJson(raw, null);
  if (!Array.isArray(saved)) return DEFAULT_FOOTER_LINKS.map((s) => ({ ...s }));
  return saved.filter(Boolean).map((s) => ({ ...newNavItem(), ...s }));
};

export const FOOTER_TEXT_DEFAULTS = {
  footer_about_id: 'Toko buku online untuk buku baru, impor, dan pre-order pilihan. Pesan mudah, lacak pesanan kapan saja.',
  footer_about_en: 'An online bookstore for new, imported, and pre-order books. Easy ordering, track your parcel anytime.',
  footer_hours: 'Senin–Sabtu, 09.00–18.00',
  footer_address: '',
  footer_copyright: '',
};

// ── Helper bersama ──────────────────────────────────────────────────────────
export const isOn = (v, fallback = true) => (v == null || v === '' ? fallback : v === '1' || v === 'true');
export const pickLang = (obj, base, lang) => (lang === 'en' ? obj?.[`${base}_en`] || obj?.[`${base}_id`] : obj?.[`${base}_id`] || obj?.[`${base}_en`]) || '';
export const serialize = (v) => JSON.stringify(v);

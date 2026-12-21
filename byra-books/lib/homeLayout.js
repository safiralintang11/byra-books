// Susunan bagian beranda (urutan, tampil/sembunyi, judul). Diatur di admin → Tampilan Website.
export const DEFAULT_HOME_SECTIONS = [
  { id: 'hero', label: 'Banner (slide atas)', desc: 'Slide besar dengan cover buku. Isi slide diatur di tab Banner.', visible: true },
  {
    id: 'shortcuts',
    label: 'Tombol pintasan bulat',
    desc: 'Cara order, katalog, lacak pesanan, chat admin.',
    visible: true,
    title_id: '',
    title_en: '',
    subtitle_id: '',
    subtitle_en: '',
  },
  {
    id: 'events',
    label: 'PO & event yang sedang buka',
    desc: 'Diambil otomatis dari menu Event & PO.',
    visible: true,
    title_id: 'Open Batch',
    title_en: 'Open Batches',
    subtitle_id: 'PO dan event yang sedang berjalan.',
    subtitle_en: 'Pre-orders and events currently running.',
  },
  {
    id: 'best',
    label: 'Buku terlaris',
    desc: 'Otomatis dari jumlah terjual.',
    visible: true,
    title_id: 'Paling dicari',
    title_en: 'Most wanted',
    subtitle_id: 'Judul favorit yang paling sering dipesan.',
    subtitle_en: 'Reader favorites that keep selling out.',
  },
  {
    id: 'preorder',
    label: 'Buku pre-order',
    desc: 'Buku dengan status pre-order.',
    visible: true,
    title_id: 'Pre-order',
    title_en: 'Pre-order',
    subtitle_id: 'Amankan judul terbatas sebelum tutup PO.',
    subtitle_en: 'Secure limited titles before the PO closes.',
  },
  {
    id: 'new',
    label: 'Buku baru',
    desc: 'Buku yang dicentang "Baru".',
    visible: false,
    title_id: 'Baru di rak',
    title_en: 'New on the shelf',
    subtitle_id: 'Tambahan terbaru untuk koleksimu.',
    subtitle_en: 'The latest additions to your collection.',
  },
  {
    id: 'ready',
    label: 'Buku ready stock',
    desc: 'Buku ready yang stoknya masih ada.',
    visible: false,
    title_id: 'Ready stock',
    title_en: 'Ready stock',
    subtitle_id: 'Stok ada di tangan, tinggal checkout.',
    subtitle_en: 'On hand and ready to ship.',
  },
  {
    id: 'cta',
    label: 'Ajakan chat admin',
    desc: 'Kotak ajakan menghubungi admin lewat WhatsApp.',
    visible: false,
    title_id: 'Bingung pilih buku berikutnya?',
    title_en: 'Not sure what to read next?',
    subtitle_id: 'Ceritakan genre atau judul yang kamu cari, admin kami bantu carikan.',
    subtitle_en: 'Tell us the genre or title you are looking for and our admin will help.',
  },
];

export const TEXT_SECTIONS = new Set(['shortcuts', 'events', 'new', 'best', 'ready', 'preorder', 'cta']);
const SECTION_IDS = DEFAULT_HOME_SECTIONS.map((s) => s.id);

export function parseHomeLayout(raw) {
  const defaults = DEFAULT_HOME_SECTIONS.map((s) => ({ ...s }));
  if (!raw) return defaults;
  let saved;
  try {
    saved = typeof raw === 'string' ? JSON.parse(raw) : raw;
  } catch {
    return defaults;
  }
  if (!Array.isArray(saved)) return defaults;

  const byId = Object.fromEntries(defaults.map((s) => [s.id, s]));
  const seen = new Set();
  const out = [];
  saved.forEach((item) => {
    if (!item || !SECTION_IDS.includes(item.id) || seen.has(item.id)) return;
    seen.add(item.id);
    const base = byId[item.id];
    const pick = (k) => (item[k] != null && item[k] !== '' ? { [k]: item[k] } : {});
    out.push({
      ...base,
      visible: item.visible !== false,
      ...pick('title_id'),
      ...pick('title_en'),
      ...pick('subtitle_id'),
      ...pick('subtitle_en'),
    });
  });
  // bagian baru yang belum pernah disimpan: sisipkan setelah tetangganya di urutan default
  defaults.forEach((base, i) => {
    if (seen.has(base.id)) return;
    const prev = defaults.slice(0, i).reverse().find((d) => out.some((o) => o.id === d.id));
    const at = prev ? out.findIndex((o) => o.id === prev.id) + 1 : 0;
    out.splice(at, 0, base);
  });
  return out;
}

export function serializeHomeLayout(layout) {
  return JSON.stringify(
    layout.map((s) => ({
      id: s.id,
      visible: s.visible !== false,
      title_id: s.title_id ?? '',
      title_en: s.title_en ?? '',
      subtitle_id: s.subtitle_id ?? '',
      subtitle_en: s.subtitle_en ?? '',
    }))
  );
}

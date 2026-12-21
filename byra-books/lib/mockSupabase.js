// ─────────────────────────────────────────────────────────────────────────────
// MODE DEMO (khusus lokal): pengganti Supabase yang menyimpan data di localStorage
// browser. Aktif bila NEXT_PUBLIC_DEMO_MODE=1 (lihat .env.development.local).
// Tidak pernah menghubungi Supabase. Hapus data demo: buka DevTools → Console,
// jalankan  localStorage.removeItem('byra-demo-db')  lalu refresh.
// ─────────────────────────────────────────────────────────────────────────────

// Akun admin dummy untuk mode demo.
export const DEMO_ADMIN = { email: 'admin@byra.test', password: 'byra123' };

const DB_KEY = 'byra-demo-db-v2';
const SESSION_KEY = 'byra-demo-session';
const FILES_KEY = 'byra-demo-files';
const isBrowser = typeof window !== 'undefined';

const uuid = () =>
  (isBrowser && crypto.randomUUID)
    ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
    });
const nowIso = () => new Date().toISOString();
const daysAgo = (n) => new Date(Date.now() - n * 86400000).toISOString();
const clone = (v) => (v == null ? v : JSON.parse(JSON.stringify(v)));
const err = (message, code) => ({ message, code });

// ── Sampul dummy (SVG) ───────────────────────────────────────────────────────
function cover(title, bg, fg = '#fff') {
  const words = title.split(' ');
  const lines = [];
  words.forEach((w) => {
    const last = lines[lines.length - 1];
    if (last && (last + ' ' + w).length <= 12) lines[lines.length - 1] = last + ' ' + w;
    else lines.push(w);
  });
  const text = lines.slice(0, 4).map((l, i) =>
    `<text x="150" y="${170 + i * 38}" font-family="Georgia,serif" font-size="30" font-weight="700" fill="${fg}" text-anchor="middle">${l}</text>`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="450" viewBox="0 0 300 450">
<rect width="300" height="450" fill="${bg}"/><rect x="18" y="18" width="264" height="414" fill="none" stroke="${fg}" stroke-opacity=".35" stroke-width="2"/>
${text}<text x="150" y="400" font-family="Arial,sans-serif" font-size="14" letter-spacing="3" fill="${fg}" fill-opacity=".7" text-anchor="middle">BYRA BOOKS</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

// ── Nilai default kolom per tabel (mengikuti supabase/schema.sql) ───────────
const DEFAULTS = {
  events: () => ({ id: uuid(), description: null, kind: 'Event', starts_on: null, ends_on: null, banner_url: null, is_active: true, batch: null, po_status: null, shipping_status: null, eta: null, created_at: nowIso() }),
  books: () => ({
    id: uuid(), author: null, publisher: null, isbn: null, pages: null, synopsis: null, category: null, stock: 0,
    price: 0, discount_price: null, year: null, weight_grams: null, language: null, cover_url: null, format: 'Paperback',
    origin: 'lokal', status: 'ready', preorder_close: null, is_bestseller: false, is_new: false, is_special: false,
    shopee_url: null, event_id: null, sold_count: 0, is_active: true, created_at: nowIso(),
  }),
  orders: () => ({
    id: uuid(), email: null, city: null, courier: null, notes: null, subtotal: 0, shipping_cost: 0, total: 0,
    status: 'received', customer_code: null, payment_plan: 'full', tracking_number: null, proof_url: null, admin_note: null, paid_amount: 0, refunded_amount: 0, created_at: nowIso(), updated_at: nowIso(),
  }),
  order_items: () => ({ id: uuid(), book_id: null, is_preorder: false, item_status: 'active', batch: null }),
  settings: () => ({ value: null }),
  calc_settings: () => ({ kurs: 0, buffer_pct: 0, fee_idr: 0, quotation_total: 0, quotation_gram: 50000, updated_at: nowIso() }),
  admins: () => ({}),
};
const PRIMARY = { settings: 'key', calc_settings: 'currency', admins: 'email' };
const UNIQUE = { books: ['isbn'], orders: ['code'] };
const pk = (table) => PRIMARY[table] || 'id';

// ── Data awal ────────────────────────────────────────────────────────────────
function seed() {
  const E = (o) => ({ ...DEFAULTS.events(), kind: 'PO', ...o });
  const ev1 = E({ title: 'Book Fair Akhir Tahun', description: 'Diskon spesial untuk buku pilihan.', kind: 'Event', starts_on: daysAgo(5).slice(0, 10), ends_on: daysAgo(-20).slice(0, 10), created_at: daysAgo(10) });
  const ev2 = E({ title: 'PO Publisher', batch: 'December', po_status: 'open', eta: 'Feb/Mar 2027', description: 'US Publisher pre-orders, closes the 25th monthly. DP 50%, ETA 1–2 months.', created_at: daysAgo(3) });
  const evMore = [
    E({ title: 'UK - 66Books', batch: '2 (Dec)', po_status: 'soon', eta: 'Mar 2027', description: 'Bargain books, ETA February 2027. 50% down payment.', created_at: daysAgo(2) }),
    E({ title: 'PO Publisher', batch: 'November', po_status: 'closed', eta: 'Feb/Mar 2027', created_at: daysAgo(40) }),
    E({ title: 'PO Publisher', batch: 'October', po_status: 'closed', shipping_status: 'Ordered', eta: 'Des/Jan 2027', created_at: daysAgo(70) }),
    E({ title: 'PO Publisher', batch: 'September', po_status: 'closed', shipping_status: 'Shipped to Indo', eta: 'Jan/Feb 2027', created_at: daysAgo(100) }),
    E({ title: 'PO Amazon (US)', batch: '1', po_status: 'closed', shipping_status: 'Arrived', eta: 'Nov 2026', created_at: daysAgo(120) }),
  ];

  const B = (o, i) => ({ ...DEFAULTS.books(), created_at: daysAgo(30 - i), ...o });
  const books = [
    { title: 'Senja di Kota Tua', author: 'Rania Putri', publisher: 'Gramedia', isbn: '9786020000101', pages: 312, category: 'Novel', stock: 12, price: 89000, discount_price: 79000, year: 2024, weight_grams: 350, language: 'Indonesia', is_new: true, is_bestseller: true, sold_count: 48, synopsis: 'Kisah dua sahabat yang bertemu kembali di kota masa kecil mereka.', bg: '#1f3a5f', event_id: ev1.id },
    { title: 'Laut Bercerita Lagi', author: 'Dimas Arya', publisher: 'Mizan', isbn: '9786020000102', pages: 280, category: 'Novel', stock: 3, price: 95000, year: 2023, weight_grams: 320, language: 'Indonesia', sold_count: 35, synopsis: 'Perjalanan seorang nelayan muda mencari arti rumah.', bg: '#2a6f97' },
    { title: 'Belajar Menghitung Bahagia', author: 'Sekar Ayu', publisher: 'Bentang', isbn: '9786020000103', pages: 220, category: 'Self Improvement', stock: 20, price: 78000, discount_price: 65000, year: 2024, weight_grams: 260, language: 'Indonesia', is_special: true, sold_count: 61, synopsis: 'Esai ringan tentang syukur dan hidup sederhana.', bg: '#c9a227', event_id: ev1.id },
    { title: 'Dongeng Sebelum Tidur', author: 'Tim Byra', publisher: 'Byra Kids', isbn: '9786020000104', pages: 96, category: 'Anak', stock: 15, price: 65000, year: 2022, weight_grams: 300, language: 'Indonesia', sold_count: 22, synopsis: 'Kumpulan dongeng bergambar untuk anak.', bg: '#e07a5f' },
    { title: 'Resep Rumahan Nusantara', author: 'Chef Lina', publisher: 'Kawan Pustaka', isbn: '9786020000105', pages: 180, category: 'Masak', stock: 2, price: 120000, year: 2021, weight_grams: 600, language: 'Indonesia', sold_count: 14, synopsis: '100 resep masakan rumahan dari seluruh Indonesia.', bg: '#6a994e' },
    { title: 'Sejarah Kecil Kopi', author: 'Bayu Pratama', publisher: 'KPG', isbn: '9786020000106', pages: 240, category: 'Non-Fiksi', stock: 8, price: 99000, year: 2023, weight_grams: 330, language: 'Indonesia', is_new: true, sold_count: 9, synopsis: 'Menelusuri jejak kopi dari kebun hingga cangkir.', bg: '#6f4e37' },
    { title: 'The Silent Garden', author: 'Emily Hart', publisher: 'Penguin', isbn: '9780140000107', pages: 400, category: 'Fantasy', stock: 5, price: 185000, year: 2023, weight_grams: 500, language: 'Inggris', origin: 'impor', format: 'Hardcover', is_bestseller: true, sold_count: 27, synopsis: 'A magical garden hides a secret older than the town itself.', bg: '#3d405b' },
    { title: 'Midnight Library Tales', author: 'James Cole', publisher: 'HarperCollins', isbn: '9780060000108', pages: 352, category: 'Fiction', stock: 0, price: 210000, year: 2024, weight_grams: 450, language: 'Inggris', origin: 'impor', status: 'preorder', preorder_close: daysAgo(-14).slice(0, 10), is_new: true, sold_count: 6, synopsis: 'Stories that only appear after midnight.', bg: '#14213d', event_id: ev2.id },
    { title: 'Ocean of Stars', author: 'Mira Chen', publisher: 'Bloomsbury', isbn: '9781400000109', pages: 420, category: 'Sci-Fi', stock: 0, price: 245000, discount_price: 225000, year: 2024, weight_grams: 520, language: 'Inggris', origin: 'impor', status: 'preorder', format: 'Hardcover', preorder_close: daysAgo(-14).slice(0, 10), sold_count: 4, synopsis: 'A crew drifts between galaxies searching for home.', bg: '#5e548e', event_id: ev2.id },
    { title: 'Small Habits, Big Life', author: 'Noah Reed', publisher: 'Random House', isbn: '9780800000110', pages: 288, category: 'Self Improvement', stock: 7, price: 175000, year: 2022, weight_grams: 380, language: 'Inggris', origin: 'impor', is_bestseller: true, sold_count: 40, synopsis: 'Practical steps to change your days, one habit at a time.', bg: '#bc4749' },
    { title: 'Puisi untuk Hujan', author: 'Aksara Biru', publisher: 'Gramedia', isbn: '9786020000111', pages: 120, category: 'Puisi', stock: 10, price: 59000, year: 2024, weight_grams: 180, language: 'Indonesia', is_new: true, sold_count: 5, synopsis: 'Kumpulan puisi tentang hujan dan kenangan.', bg: '#457b9d' },
    { title: 'Petualangan Si Kancil', author: 'Tim Byra', publisher: 'Byra Kids', isbn: '9786020000112', pages: 64, category: 'Anak', stock: 25, price: 45000, year: 2023, weight_grams: 200, language: 'Indonesia', sold_count: 30, synopsis: 'Cerita rakyat klasik dengan ilustrasi berwarna.', bg: '#f4a261', fg: '#1d3557' },
  ].map(({ bg, fg, ...b }, i) => B({ ...b, cover_url: cover(b.title, bg, fg) }, i));

  const orders = [];
  const order_items = [];
  const mkOrder = (o, items) => {
    const row = { ...DEFAULTS.orders(), ...o };
    let sub = 0;
    items.forEach(([bi, qty]) => {
      const b = books[bi];
      const price = b.discount_price && b.discount_price < b.price ? b.discount_price : b.price;
      sub += price * qty;
      const ev = [ev1, ev2].find((e) => e.id === b.event_id);
      order_items.push({ ...DEFAULTS.order_items(), order_id: row.id, book_id: b.id, title: b.title, price, qty, is_preorder: b.status === 'preorder', batch: ev ? `${ev.title}${ev.batch ? ` — Batch ${ev.batch}` : ''}` : null });
    });
    row.subtotal = sub;
    row.total = sub + (row.shipping_cost || 0);
    orders.push(row);
  };
  mkOrder({ code: 'BYRA-DEMO01', customer_code: 'BYR-AY4101', customer_name: 'Ayu Lestari', phone: '081234567801', address: 'Jl. Melati No. 1', city: 'Bandung', courier: 'JNE', status: 'received', created_at: daysAgo(0), updated_at: daysAgo(0) }, [[0, 1], [2, 1]]);
  mkOrder({ code: 'BYRA-DEMO02', customer_code: 'BYR-BU4102', customer_name: 'Budi Santoso', phone: '081234567802', address: 'Jl. Kenanga No. 7', city: 'Jakarta', courier: 'SiCepat', shipping_cost: 15000, paid_amount: 200000, status: 'packed', created_at: daysAgo(1), updated_at: daysAgo(1) }, [[6, 1]]);
  mkOrder({ code: 'BYRA-DEMO03', customer_code: 'BYR-CI4103', customer_name: 'Citra Dewi', phone: '081234567803', address: 'Jl. Mawar No. 3', city: 'Surabaya', courier: 'J&T', shipping_cost: 20000, paid_amount: 195000, status: 'shipped', tracking_number: 'JT0001234567', created_at: daysAgo(3), updated_at: daysAgo(2) }, [[3, 2], [11, 1]]);
  mkOrder({ code: 'BYRA-DEMO05', customer_code: 'BYR-NU8989', customer_name: 'Nurul Aini', phone: '081988989841', address: 'Jl. Dahlia No. 5', city: 'Malang', courier: 'JNE', status: 'ordered', payment_plan: 'dp50', created_at: daysAgo(2), updated_at: daysAgo(1) }, [[7, 1], [8, 1], [6, 1]]);
  {
    // contoh: PO "Ocean of Stars" tidak dapat stok → OOS
    const o = orders[orders.length - 1];
    const oosItem = order_items.find((i) => i.order_id === o.id && i.book_id === books[8].id);
    oosItem.item_status = 'oos';
    o.paid_amount = 620000; // sudah lunas sebelum OOS → ada refund
    o.subtotal -= oosItem.price * oosItem.qty;
    o.total = o.subtotal + (o.shipping_cost || 0);
  }
  // pelanggan yang sama order lagi → kode customer tetap BYR-NU8989
  mkOrder({ code: 'BYRA-DEMO07', customer_code: 'BYR-NU8989', customer_name: 'Nurul Aini', phone: '081988989841', address: 'Jl. Dahlia No. 5', city: 'Malang', courier: 'JNE', status: 'received', payment_plan: 'dp50', paid_amount: 142000, created_at: daysAgo(0), updated_at: daysAgo(0) }, [[8, 1], [10, 1]]);
  mkOrder({ code: 'BYRA-DEMO06', customer_code: 'BYR-SA4106', customer_name: 'Sari Putri', phone: '081277776666', address: 'Jl. Teratai No. 2', city: 'Depok', courier: 'JNE', status: 'received', payment_plan: 'dp50', created_at: daysAgo(1), updated_at: daysAgo(1) }, [[7, 1]]);
  orders[orders.length - 1].paid_amount = 105000; // contoh DP 50%
  mkOrder({ code: 'BYRA-DEMO04', customer_code: 'BYR-DA4104', customer_name: 'Dani Kurnia', phone: '081234567804', address: 'Jl. Anggrek No. 9', city: 'Yogyakarta', courier: 'JNE', paid_amount: 274000, status: 'shipped', created_at: daysAgo(8), updated_at: daysAgo(5) }, [[9, 1], [5, 1]]);

  const settings = [
    ['store_name', 'Byra Books (Demo)'], ['wa_number', '6280000000000'], ['bank_info', 'Transfer ke: BANK DEMO a.n. Byra Books No. Rek 0000000000'],
    ['qris_url', ''], ['announcement', 'Mode demo lokal: data ini dummy dan hanya tersimpan di browser kamu.'],
    ['announcement_id', 'Mode demo lokal: data ini dummy dan hanya tersimpan di browser kamu.'],
    ['announcement_en', 'Local demo mode: this data is dummy and only stored in your browser.'],
    ['instagram_url', ''], ['shopee_url', ''], ['join_group_url', ''], ['show_calculator', '1'],
    ['catalog_default_view', 'grid'], ['catalog_show_filters', '1'], ['catalog_show_covers', '1'], ['home_layout', ''], ['about_sections', ''],
  ].map(([key, value]) => ({ key, value }));

  const calc_settings = [
    { ...DEFAULTS.calc_settings(), currency: 'USD', kurs: 16000, buffer_pct: 2, fee_idr: 25000, quotation_total: 600, quotation_gram: 50000 },
    { ...DEFAULTS.calc_settings(), currency: 'GBP', kurs: 20500, buffer_pct: 2, fee_idr: 25000, quotation_total: 480, quotation_gram: 50000 },
  ];

  return { events: [ev1, ev2, ...evMore], books, orders, order_items, settings, calc_settings, admins: [{ email: DEMO_ADMIN.email }] };
}

// ── Penyimpanan ──────────────────────────────────────────────────────────────
let DB = null;
const db = () => {
  if (DB) return DB;
  if (isBrowser) {
    try { DB = JSON.parse(localStorage.getItem(DB_KEY)); } catch { DB = null; }
  }
  if (!DB) { DB = seed(); persist(); }
  return DB;
};
function persist() {
  if (!isBrowser) return;
  try { localStorage.setItem(DB_KEY, JSON.stringify(DB)); } catch (e) { console.warn('[Demo] Gagal menyimpan ke localStorage:', e); }
}

// realtime sederhana: listener per tabel
const tableListeners = new Map();
const notify = (table) => (tableListeners.get(table) || []).forEach((fn) => { try { fn(); } catch { /* abaikan */ } });

// ── Filter ───────────────────────────────────────────────────────────────────
const cmp = (a, b) => {
  if (a == null && b == null) return 0;
  if (a == null) return -1;
  if (b == null) return 1;
  if (typeof a === 'number' || typeof b === 'number') {
    const na = Number(a); const nb = Number(b);
    if (!Number.isNaN(na) && !Number.isNaN(nb)) return na - nb;
  }
  if (typeof a === 'boolean' || typeof b === 'boolean') return String(a) === String(b) ? 0 : (String(a) < String(b) ? -1 : 1);
  return String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0;
};
const eqv = (a, b) => (a == null || b == null ? a == b : cmp(a, b) === 0); // eslint-disable-line eqeqeq
const likeToRegex = (pat, flags) => new RegExp(`^${String(pat).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*').replace(/_/g, '.')}$`, flags);

function parseOrExpr(expr) {
  // contoh: "title.ilike.%abc%,author.ilike.%abc%"
  return expr.split(',').map((part) => {
    const [col, op, ...rest] = part.split('.');
    const val = rest.join('.');
    return (r) => {
      const v = r[col];
      switch (op) {
        case 'ilike': return v != null && likeToRegex(val, 'i').test(String(v));
        case 'like': return v != null && likeToRegex(val, '').test(String(v));
        case 'eq': return eqv(v, val);
        case 'neq': return !eqv(v, val);
        case 'is': return val === 'null' ? v == null : String(v) === val;
        default: return false;
      }
    };
  });
}

// ── Query builder (meniru @supabase/supabase-js) ────────────────────────────
class Query {
  constructor(table) {
    this.table = table;
    this.action = 'select';
    this.filters = [];
    this.orders = [];
    this.lim = null;
    this.rng = null;
    this.cols = '*';
    this.opts = {};
    this.singleMode = null; // 'single' | 'maybe'
    this.returning = false;
  }

  select(cols = '*', opts = {}) {
    if (this.action === 'select') { this.cols = cols; this.opts = opts; } else { this.returning = true; this.cols = cols; }
    return this;
  }
  insert(rows, opts = {}) { this.action = 'insert'; this.payload = rows; this.mopts = opts; return this; }
  upsert(rows, opts = {}) { this.action = 'upsert'; this.payload = rows; this.mopts = opts; return this; }
  update(patch) { this.action = 'update'; this.payload = patch; return this; }
  delete() { this.action = 'delete'; return this; }

  eq(c, v) { this.filters.push((r) => eqv(r[c], v)); return this; }
  neq(c, v) { this.filters.push((r) => !eqv(r[c], v)); return this; }
  gt(c, v) { this.filters.push((r) => r[c] != null && cmp(r[c], v) > 0); return this; }
  gte(c, v) { this.filters.push((r) => r[c] != null && cmp(r[c], v) >= 0); return this; }
  lt(c, v) { this.filters.push((r) => r[c] != null && cmp(r[c], v) < 0); return this; }
  lte(c, v) { this.filters.push((r) => r[c] != null && cmp(r[c], v) <= 0); return this; }
  in(c, arr) { const list = arr || []; this.filters.push((r) => list.some((v) => eqv(r[c], v))); return this; }
  is(c, v) { this.filters.push((r) => (v === null ? r[c] == null : r[c] === v)); return this; }
  ilike(c, p) { this.filters.push((r) => r[c] != null && likeToRegex(p, 'i').test(String(r[c]))); return this; }
  like(c, p) { this.filters.push((r) => r[c] != null && likeToRegex(p, '').test(String(r[c]))); return this; }
  match(obj) { Object.entries(obj || {}).forEach(([c, v]) => this.eq(c, v)); return this; }
  not(c, op, v) {
    if (op === 'is') this.filters.push((r) => (v === null || v === 'null' ? r[c] != null : r[c] !== v));
    else if (op === 'eq') this.filters.push((r) => !eqv(r[c], v));
    else if (op === 'in') { const list = String(v).replace(/[()]/g, '').split(','); this.filters.push((r) => !list.some((x) => eqv(r[c], x))); }
    return this;
  }
  or(expr) { const fs = parseOrExpr(expr); this.filters.push((r) => fs.some((f) => f(r))); return this; }
  filter(c, op, v) {
    const map = { eq: 'eq', neq: 'neq', gt: 'gt', gte: 'gte', lt: 'lt', lte: 'lte', ilike: 'ilike', like: 'like', is: 'is' };
    if (map[op]) return this[map[op]](c, v);
    return this;
  }
  order(c, { ascending = true } = {}) { this.orders.push([c, ascending]); return this; }
  limit(n) { this.lim = n; return this; }
  range(from, to) { this.rng = [from, to]; return this; }
  single() { this.singleMode = 'single'; return this; }
  maybeSingle() { this.singleMode = 'maybe'; return this; }

  then(resolve, reject) {
    let res;
    try { res = this.run(); } catch (e) { res = { data: null, error: err(e.message || String(e)), count: null }; }
    return Promise.resolve(res).then(resolve, reject);
  }
  catch(fn) { return this.then(undefined, fn); }

  matches(rows) { return rows.filter((r) => this.filters.every((f) => f(r))); }

  project(rows) {
    const cols = String(this.cols || '*');
    // ambil relasi "nama(*)" lalu kolom biasa
    const rels = [];
    const plain = cols.replace(/(\w+)\s*\(([^)]*)\)/g, (_, rel) => { rels.push(rel); return ''; })
      .split(',').map((s) => s.trim()).filter(Boolean);
    const all = plain.length === 0 || plain.includes('*');
    return rows.map((r) => {
      const out = all ? clone(r) : Object.fromEntries(plain.map((c) => [c, clone(r[c])]));
      rels.forEach((rel) => {
        if (rel === 'order_items' && this.table === 'orders') out.order_items = clone(db().order_items.filter((i) => i.order_id === r.id));
      });
      return out;
    });
  }

  finish(rows) {
    const data = this.project(rows);
    if (this.singleMode) {
      if (data.length === 0) return this.singleMode === 'maybe' ? { data: null, error: null } : { data: null, error: err('JSON object requested, multiple (or no) rows returned', 'PGRST116') };
      if (data.length > 1) return { data: null, error: err('JSON object requested, multiple (or no) rows returned', 'PGRST116') };
      return { data: data[0], error: null };
    }
    return { data, error: null };
  }

  run() {
    const d = db();
    if (!d[this.table]) return { data: null, error: err(`relation "public.${this.table}" does not exist`, '42P01') };
    const tbl = d[this.table];

    if (this.action === 'select') {
      let rows = this.matches(tbl);
      if (this.orders.length) {
        rows = [...rows].sort((a, b) => {
          for (const [c, asc] of this.orders) {
            const x = cmp(a[c], b[c]);
            if (x !== 0) return asc ? x : -x;
          }
          return 0;
        });
      }
      const count = this.opts.count ? rows.length : null;
      if (this.rng) rows = rows.slice(this.rng[0], this.rng[1] + 1);
      if (this.lim != null) rows = rows.slice(0, this.lim);
      if (this.opts.head) return { data: null, error: null, count };
      return { ...this.finish(rows), count };
    }

    if (this.action === 'insert' || this.action === 'upsert') {
      const list = Array.isArray(this.payload) ? this.payload : [this.payload];
      const conflictCol = this.mopts?.onConflict || pk(this.table);
      const out = [];
      const staged = clone(tbl);
      for (const raw of list) {
        const existing = this.action === 'upsert' && raw[conflictCol] != null
          ? staged.find((r) => eqv(r[conflictCol], raw[conflictCol])) : null;
        if (existing) {
          Object.assign(existing, raw);
          out.push(existing);
          continue;
        }
        const row = { ...(DEFAULTS[this.table] ? DEFAULTS[this.table]() : { id: uuid() }) };
        Object.entries(raw).forEach(([k, v]) => { if (v !== undefined) row[k] = v; });
        for (const col of [pk(this.table), ...(UNIQUE[this.table] || [])]) {
          if (row[col] != null && staged.some((r) => eqv(r[col], row[col]))) {
            return { data: null, error: err(`duplicate key value violates unique constraint "${this.table}_${col}_key"`, '23505') };
          }
        }
        if (this.table === 'orders') fillCustomerCode(row, staged);
        staged.push(row);
        out.push(row);
      }
      d[this.table] = staged;
      persist(); notify(this.table);
      return this.returning || this.singleMode ? this.finish(out) : { data: null, error: null };
    }

    if (this.action === 'update') {
      const rows = this.matches(tbl);
      for (const r of rows) {
        if (this.table === 'orders') {
          const e = beforeOrderUpdate(r, { ...r, ...this.payload });
          if (e) return { data: null, error: err(e) };
        }
        Object.assign(r, this.payload);
        if (this.table === 'orders') r.updated_at = nowIso();
      }
      persist(); notify(this.table);
      return this.returning ? this.finish(rows) : { data: null, error: null };
    }

    if (this.action === 'delete') {
      const rows = this.matches(tbl);
      const ids = new Set(rows.map((r) => r[pk(this.table)]));
      d[this.table] = tbl.filter((r) => !ids.has(r[pk(this.table)]));
      if (this.table === 'orders') d.order_items = d.order_items.filter((i) => !ids.has(i.order_id));
      if (this.table === 'books') d.order_items.forEach((i) => { if (ids.has(i.book_id)) i.book_id = null; });
      if (this.table === 'events') d.books.forEach((b) => { if (ids.has(b.event_id)) b.event_id = null; });
      persist(); notify(this.table);
      return this.returning ? this.finish(rows) : { data: null, error: null };
    }
    return { data: null, error: err('Aksi tidak dikenal') };
  }
}

// trigger orders_restore_stock (status 'cancelled', hanya buku aktif)
function beforeOrderUpdate(oldRow, newRow) {
  const d = db();
  const items = d.order_items.filter((i) => i.order_id === oldRow.id && i.book_id && (i.item_status || 'active') === 'active');
  const bookOf = (i) => d.books.find((b) => b.id === i.book_id);
  if (newRow.status === 'cancelled' && oldRow.status !== 'cancelled') {
    items.forEach((i) => {
      const b = bookOf(i); if (!b) return;
      if (!i.is_preorder) b.stock += i.qty;
      b.sold_count = Math.max(b.sold_count - i.qty, 0);
    });
  } else if (oldRow.status === 'cancelled' && newRow.status !== 'cancelled') {
    for (const i of items) {
      const b = bookOf(i);
      if (b && !i.is_preorder && b.stock < i.qty) return `Stok "${b.title}" tidak cukup (${b.stock}) untuk mengaktifkan kembali pesanan ini`;
    }
    items.forEach((i) => {
      const b = bookOf(i); if (!b) return;
      if (!i.is_preorder) b.stock -= i.qty;
      b.sold_count += i.qty;
    });
  }
  return null;
}

// trigger orders_fill_customer_code: satu kode per nomor WA (9 digit terakhir)
const phoneKey = (s) => String(s || '').replace(/\D/g, '').slice(-9);
function genCustomerCode(name, orders) {
  const pre = (String(name || '').replace(/[^A-Za-z]/g, '').slice(0, 2).toUpperCase() + 'XX').slice(0, 2);
  let c;
  do { c = `BYR-${pre}${String(Math.floor(Math.random() * 10000)).padStart(4, '0')}`; } while (orders.some((o) => o.customer_code === c));
  return c;
}
function fillCustomerCode(row, orders) {
  if (row.customer_code && String(row.customer_code).trim()) { row.customer_code = String(row.customer_code).trim().toUpperCase(); return; }
  const key = phoneKey(row.phone);
  // nomor terlalu pendek/kosong (mis. data import) → jangan digabung dengan pelanggan lain
  const prev = key.length < 6 ? null : orders.filter((o) => o.customer_code && phoneKey(o.phone) === key).sort((a, b) => cmp(a.created_at, b.created_at))[0];
  row.customer_code = prev ? prev.customer_code : genCustomerCode(row.customer_name, orders);
}

function recalcOrder(d, orderId) {
  const o = d.orders.find((x) => x.id === orderId);
  const sub = d.order_items.filter((x) => x.order_id === orderId && (x.item_status || 'active') === 'active').reduce((sum, x) => sum + Number(x.price) * x.qty, 0);
  o.subtotal = sub;
  o.total = sub + Number(o.shipping_cost || 0);
  return o;
}

// ── RPC ──────────────────────────────────────────────────────────────────────
const digitsOf = (s) => String(s || '').replace(/\D/g, '');
const phoneMatches = (a, b) => digitsOf(a).slice(-8) === digitsOf(b).slice(-8);

const RPC = {
  is_admin() {
    const s = readSession();
    return !!s && db().admins.some((a) => a.email.toLowerCase() === s.user.email.toLowerCase());
  },
  create_order({ p }) {
    const t = (v) => String(v ?? '').trim();
    if (!t(p?.customer_name) || !t(p?.phone) || !t(p?.address)) throw new Error('Nama, nomor WhatsApp, dan alamat wajib diisi');
    const dg = digitsOf(p.phone).length;
    if (dg < 9 || dg > 15) throw new Error('Nomor WhatsApp tidak valid (9–15 angka)');
    if (!Array.isArray(p.items) || p.items.length === 0) throw new Error('Keranjang kosong');
    const d = db();
    const books = clone(d.books);
    let code;
    do { code = `BYRA-${Math.random().toString(16).slice(2, 8).toUpperCase()}`; } while (d.orders.some((o) => o.code === code));
    const order = { ...DEFAULTS.orders(), code, customer_name: t(p.customer_name), phone: t(p.phone), email: t(p.email) || null, address: t(p.address), city: t(p.city) || null, courier: t(p.courier) || null, notes: t(p.notes) || null };
    fillCustomerCode(order, d.orders);
    const items = [];
    let sub = 0;
    for (const it of p.items) {
      const qty = Math.min(Math.max(parseInt(it.qty, 10) || 1, 1), 999);
      const b = books.find((x) => x.id === it.book_id && x.is_active);
      if (!b) throw new Error('Buku tidak ditemukan atau sudah tidak dijual');
      if (b.status === 'ready') {
        if (b.stock < qty) throw new Error(`Stok "${b.title}" tidak cukup (sisa ${b.stock})`);
        b.stock -= qty;
      }
      b.sold_count += qty;
      const price = b.discount_price != null && Number(b.discount_price) < Number(b.price) ? Number(b.discount_price) : Number(b.price);
      const ev = d.events.find((e) => e.id === b.event_id);
      items.push({ ...DEFAULTS.order_items(), order_id: order.id, book_id: b.id, title: b.title, price, qty, is_preorder: b.status === 'preorder', batch: ev ? `${ev.title}${ev.batch && String(ev.batch).trim() ? ` — Batch ${String(ev.batch).trim()}` : ''}` : null });
      sub += price * qty;
    }
    order.subtotal = sub; order.total = sub;
    order.payment_plan = items.some((i) => i.is_preorder) && p.payment_plan === 'dp50' ? 'dp50' : 'full';
    d.books = books; d.orders.push(order); d.order_items.push(...items);
    persist(); notify('orders'); notify('books');
    return { code, customer_code: order.customer_code, total: sub, payment_plan: order.payment_plan };
  },
  track_order({ p_code, p_phone }) {
    if (digitsOf(p_phone).length < 6) return null;
    const d = db();
    const code = String(p_code || '').trim().toUpperCase();
    const hit = d.orders
      .filter((x) => (String(x.customer_code || '').toUpperCase() === code || x.code.toUpperCase() === code) && phoneMatches(x.phone, p_phone))
      .sort((a, b) => cmp(b.created_at, a.created_at))[0];
    if (!hit || !hit.customer_code) return null;
    const pick = ['code', 'status', 'payment_plan', 'address', 'courier', 'subtotal', 'shipping_cost', 'total', 'paid_amount', 'refunded_amount', 'tracking_number', 'proof_url', 'created_at', 'updated_at'];
    const orders = d.orders
      .filter((x) => x.customer_code === hit.customer_code && phoneMatches(x.phone, p_phone))
      .sort((a, b) => cmp(b.created_at, a.created_at))
      .map((o) => ({
        ...Object.fromEntries(pick.map((k) => [k, o[k]])),
        items: d.order_items.filter((i) => i.order_id === o.id).map((i) => {
          const b = d.books.find((x) => x.id === i.book_id) || {};
          return { book_id: i.book_id, title: i.title, price: i.price, qty: i.qty, is_preorder: i.is_preorder, item_status: i.item_status || 'active', batch: i.batch ?? null, author: b.author ?? null, cover_url: b.cover_url ?? null, book_status: b.status ?? null, stock: b.stock ?? null, isbn: b.isbn ?? null };
        }),
      }));
    return { customer_code: hit.customer_code, customer_name: hit.customer_name, orders };
  },
  attach_proof({ p_code, p_phone, p_url }) {
    if (digitsOf(p_phone).length < 6) return false;
    const o = db().orders.find((x) => x.code.toUpperCase() === String(p_code || '').trim().toUpperCase());
    if (!o || !phoneMatches(o.phone, p_phone)) return false;
    o.proof_url = p_url; o.updated_at = nowIso();
    persist(); notify('orders');
    return true;
  },
  set_item_status({ p_item, p_status }) {
    if (!RPC.is_admin()) throw new Error('Hanya admin yang boleh mengubah status barang');
    if (!['active', 'oos', 'cancelled'].includes(p_status)) throw new Error(`Status tidak dikenal: ${p_status}`);
    const d = db();
    const it = d.order_items.find((x) => x.id === p_item);
    if (!it) throw new Error('Barang pesanan tidak ditemukan');
    const from = it.item_status || 'active';
    const parent = d.orders.find((x) => x.id === it.order_id);
    if (from !== p_status) {
      const b = d.books.find((x) => x.id === it.book_id);
      if (b && parent.status !== 'cancelled') {
        if (from === 'active' && p_status !== 'active') b.sold_count = Math.max(b.sold_count - it.qty, 0);
        else if (from !== 'active' && p_status === 'active') b.sold_count += it.qty;
        if (!it.is_preorder) {
          if (p_status === 'cancelled') b.stock += it.qty;
          else if (from === 'cancelled') {
            if (b.stock < it.qty) throw new Error(`Stok "${it.title}" tidak cukup untuk mengaktifkan lagi buku ini`);
            b.stock -= it.qty;
          }
        }
      }
      it.item_status = p_status;
    }
    const o = recalcOrder(d, it.order_id);
    persist(); notify('orders'); notify('order_items'); notify('books');
    return { order_id: o.id, total: o.total };
  },
  set_item_price({ p_item, p_price }) {
    if (!RPC.is_admin()) throw new Error('Hanya admin yang boleh mengubah harga');
    const price = Number(p_price);
    if (p_price === null || p_price === '' || !Number.isFinite(price) || price < 0) throw new Error('Harga tidak valid');
    const d = db();
    const it = d.order_items.find((x) => x.id === p_item);
    if (!it) throw new Error('Barang pesanan tidak ditemukan');
    it.price = Math.round(price);
    const o = recalcOrder(d, it.order_id);
    persist(); notify('orders'); notify('order_items');
    return { order_id: o.id, total: o.total };
  },
  calc_currencies() {
    return db().calc_settings.filter((s) => s.kurs > 0 && s.quotation_total > 0 && s.quotation_gram > 0).map((s) => s.currency).sort();
  },
  calc_quote({ p_currency, p_price, p_qty, p_weight }) {
    const cur = String(p_currency || '').trim().toUpperCase();
    const s = db().calc_settings.find((x) => x.currency === cur);
    if (!s || !(s.kurs > 0) || !(s.quotation_total > 0) || !(s.quotation_gram > 0)) throw new Error('Kalkulator untuk mata uang ini belum tersedia');
    const price = Number(p_price); const qty = Number(p_qty); const weight = Number(p_weight);
    if (!(price > 0) || price > 100000) throw new Error('Harga tidak valid');
    if (!(qty >= 1) || qty > 1000 || !Number.isInteger(qty)) throw new Error('Jumlah tidak valid');
    if (!(weight > 0) || weight > 100000) throw new Error('Berat tidak valid');
    const kursCust = s.kurs * (1 + (Number(s.buffer_pct) || 0) / 100);
    const tarif = (s.quotation_total * kursCust) / s.quotation_gram;
    const total = Math.ceil((price * kursCust * qty + qty * weight * tarif + qty * (Number(s.fee_idr) || 0)) / 1000 - 1e-9) * 1000;
    return { currency: cur, total, equivalent: Math.round((total / s.kurs) * 100) / 100 };
  },
};

// ── Auth ─────────────────────────────────────────────────────────────────────
const authListeners = new Set();
function readSession() {
  if (!isBrowser) return null;
  try { return JSON.parse(localStorage.getItem(SESSION_KEY)); } catch { return null; }
}
function writeSession(s) {
  if (!isBrowser) return;
  if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s)); else localStorage.removeItem(SESSION_KEY);
  authListeners.forEach((fn) => setTimeout(() => fn(s ? 'SIGNED_IN' : 'SIGNED_OUT', s), 0));
}

const auth = {
  async getSession() { return { data: { session: readSession() }, error: null }; },
  async getUser() { const s = readSession(); return { data: { user: s?.user ?? null }, error: null }; },
  async signInWithPassword({ email, password }) {
    if (String(email).trim().toLowerCase() !== DEMO_ADMIN.email || password !== DEMO_ADMIN.password) {
      return { data: { session: null, user: null }, error: err('Invalid login credentials') };
    }
    const session = { access_token: 'demo', user: { id: 'demo-admin', email: DEMO_ADMIN.email } };
    writeSession(session);
    return { data: { session, user: session.user }, error: null };
  },
  async signOut() { writeSession(null); return { error: null }; },
  onAuthStateChange(fn) {
    authListeners.add(fn);
    return { data: { subscription: { unsubscribe: () => authListeners.delete(fn) } } };
  },
};

// ── Storage (file disimpan sebagai data URL) ────────────────────────────────
let FILES = null;
const files = () => {
  if (FILES) return FILES;
  try { FILES = (isBrowser && JSON.parse(localStorage.getItem(FILES_KEY))) || {}; } catch { FILES = {}; }
  return FILES;
};
const readAsDataUrl = (file) => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(r.result);
  r.onerror = () => reject(r.error);
  r.readAsDataURL(file);
});
const storage = {
  from(bucket) {
    return {
      async upload(path, file) {
        try {
          const key = `${bucket}/${path}`;
          files()[key] = await readAsDataUrl(file);
          try { localStorage.setItem(FILES_KEY, JSON.stringify(FILES)); } catch { /* file besar: hanya tersimpan di memori */ }
          return { data: { path }, error: null };
        } catch (e) { return { data: null, error: err(e.message || 'Upload gagal') }; }
      },
      getPublicUrl(path) { return { data: { publicUrl: files()[`${bucket}/${path}`] || '' } }; },
      async remove(paths) { (paths || []).forEach((p) => delete files()[`${bucket}/${p}`]); return { data: null, error: null }; },
    };
  },
};

// ── Klien ────────────────────────────────────────────────────────────────────
export function createMockClient() {
  if (isBrowser) console.info(`[Byra Books] MODE DEMO aktif: data dummy di localStorage, login admin ${DEMO_ADMIN.email}`);
  return {
    from: (table) => new Query(table),
    async rpc(name, args = {}) {
      const fn = RPC[name];
      if (!fn) return { data: null, error: err(`Could not find the function public.${name}`) };
      try { return { data: clone(fn(args)), error: null }; } catch (e) { return { data: null, error: err(e.message) }; }
    },
    auth,
    storage,
    channel() {
      const subs = [];
      const ch = {
        on(_type, filter, cb) { subs.push([filter?.table, cb]); return ch; },
        subscribe() {
          subs.forEach(([t, cb]) => { if (!tableListeners.has(t)) tableListeners.set(t, []); tableListeners.get(t).push(cb); });
          return ch;
        },
        unsubscribe() { subs.forEach(([t, cb]) => tableListeners.set(t, (tableListeners.get(t) || []).filter((x) => x !== cb))); },
      };
      return ch;
    },
    removeChannel(ch) { ch?.unsubscribe?.(); return Promise.resolve('ok'); },
  };
}

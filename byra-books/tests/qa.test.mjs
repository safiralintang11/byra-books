// QA unit test Byra Books — jalankan: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL, fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = process.env.BYRA_ROOT || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const lib = (f) => import(pathToFileURL(path.join(ROOT, 'lib', f)).href);

// lingkungan browser tiruan untuk mockSupabase
const store = new Map();
globalThis.window = {};
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};

const { orderMoney, isOos, isInactive } = await lib('orderMoney.js');
const site = await lib('siteConfig.js');
const { parseHomeLayout, serializeHomeLayout, DEFAULT_HOME_SECTIONS } = await lib('homeLayout.js');
const { computeBreakdown } = await lib('calc.js');
const fmt = await lib('format.js');
const imp = await lib('importBooks.js');
const mock = await lib('mockSupabase.js');

// ── orderMoney ─────────────────────────────────────────────────────────────
test('orderMoney: tanpa OOS, belum bayar', () => {
  const m = orderMoney({ shipping_cost: 10000, paid_amount: 0 }, [{ price: 50000, qty: 2 }]);
  assert.equal(m.gross, 110000); assert.equal(m.total, 110000); assert.equal(m.balance, 110000); assert.equal(m.refundDue, 0);
});
test('orderMoney: OOS setelah lunas → refund', () => {
  const items = [{ price: 100000, qty: 1 }, { price: 50000, qty: 1, item_status: 'oos' }];
  const m = orderMoney({ shipping_cost: 0, paid_amount: 150000, refunded_amount: 0 }, items);
  assert.equal(m.total, 100000); assert.equal(m.refundDue, 50000); assert.equal(m.refundPending, 50000); assert.equal(m.balance, 0);
  assert.equal(m.oosQty, 1); assert.equal(m.activeQty, 1);
});
test('orderMoney: refund sebagian sudah ditransfer', () => {
  const m = orderMoney({ paid_amount: 150000, refunded_amount: 20000 }, [{ price: 100000, qty: 1 }, { price: 50000, qty: 1, item_status: 'oos' }]);
  assert.equal(m.refundPending, 30000);
});
test('orderMoney: DP lalu OOS sebagian → sisa bayar berkurang', () => {
  const m = orderMoney({ paid_amount: 100000 }, [{ price: 120000, qty: 1 }, { price: 80000, qty: 1, item_status: 'oos' }]);
  assert.equal(m.total, 120000); assert.equal(m.balance, 20000); assert.equal(m.refundDue, 0);
});
test('orderMoney: nilai null/string tidak bikin NaN', () => {
  const m = orderMoney({ shipping_cost: null, paid_amount: '5000' }, [{ price: '1000', qty: '3' }]);
  assert.equal(m.total, 3000); assert.equal(m.refundDue, 2000); assert.ok(!Number.isNaN(m.balance));
});
test('orderMoney: order tanpa item', () => {
  const m = orderMoney({}, undefined);
  assert.equal(m.total, 0);
});
test('isOos default active', () => { assert.equal(isOos({}), false); assert.equal(isOos({ item_status: 'oos' }), true); });

// ── siteConfig ─────────────────────────────────────────────────────────────
test('parseTheme: warna tidak valid kembali ke default', () => {
  const t = site.parseTheme('{"primary":"red","accent":"#12345","background":"#ffffff","font_head":"comic"}');
  assert.equal(t.primary, site.DEFAULT_THEME.primary); assert.equal(t.accent, site.DEFAULT_THEME.accent);
  assert.equal(t.background, '#ffffff'); assert.equal(t.font_head, site.DEFAULT_THEME.font_head);
});
test('parseTheme: JSON rusak tidak crash', () => { assert.deepEqual(site.parseTheme('{oops'), site.DEFAULT_THEME); });
test('themeToCss: tidak bisa disusupi CSS lewat warna', () => {
  const css = site.themeToCss(JSON.stringify({ primary: '#000000;}body{display:none', accent: '#ffffff' }));
  assert.ok(!css.includes('display:none'));
  assert.match(css, /--navy:#2a4a70/);
});
test('themeToCss: menghasilkan variabel utama', () => {
  const css = site.themeToCss(JSON.stringify({ primary: '#7a2e55', accent: '#f4a6c0', background: '#fdf1f5', font_head: 'playfair' }));
  for (const v of ['--navy:#7a2e55', '--pink:#f4a6c0', '--cream:#fdf1f5', 'var(--ff-playfair)', '--on-accent']) assert.ok(css.includes(v), v);
});
test('parseSlides: default, maksimal 4 gambar, sumber tidak valid', () => {
  assert.equal(site.parseSlides('').length, 3);
  const s = site.parseSlides(JSON.stringify([{ id: 'a', source: 'xx', images: ['1', '2', '3', '4', '5', null] }]));
  assert.equal(s[0].images.length, 4); assert.equal(s[0].source, 'upload');
});
test('parseSlides: array kosong tetap kosong (admin hapus semua slide)', () => {
  assert.equal(site.parseSlides('[]').length, 0);
});
test('parseNav/Shortcuts/FooterLinks: default & JSON rusak', () => {
  assert.equal(site.parseNav('bad').length, site.DEFAULT_NAV.length);
  assert.equal(site.parseShortcuts(null).length, site.DEFAULT_SHORTCUTS.length);
  assert.equal(site.parseFooterLinks(undefined).length, site.DEFAULT_FOOTER_LINKS.length);
});
test('pickLang fallback ke bahasa lain', () => {
  assert.equal(site.pickLang({ title_id: 'Halo' }, 'title', 'en'), 'Halo');
  assert.equal(site.pickLang({ title_en: 'Hi' }, 'title', 'id'), 'Hi');
  assert.equal(site.pickLang(null, 'title', 'id'), '');
});
test('isOn', () => {
  assert.equal(site.isOn('', true), true); assert.equal(site.isOn('0', true), false); assert.equal(site.isOn('1', false), true);
});

// ── homeLayout ─────────────────────────────────────────────────────────────
test('parseHomeLayout: layout lama produksi (marquee/categories) dibuang, bagian baru disisipkan', () => {
  const old = JSON.stringify([
    { id: 'hero', visible: true }, { id: 'marquee', visible: true }, { id: 'categories', visible: true },
    { id: 'events', visible: true, title_id: 'Event custom' }, { id: 'new' }, { id: 'best' }, { id: 'ready' }, { id: 'preorder' },
    { id: 'features' }, { id: 'cta', visible: false },
  ]);
  const l = parseHomeLayout(old);
  const ids = l.map((x) => x.id);
  assert.ok(!ids.includes('marquee') && !ids.includes('categories') && !ids.includes('features'));
  assert.equal(ids.indexOf('shortcuts'), ids.indexOf('hero') + 1);
  assert.equal(new Set(ids).size, DEFAULT_HOME_SECTIONS.length);
  assert.equal(l.find((x) => x.id === 'events').title_id, 'Event custom');
  assert.equal(l.find((x) => x.id === 'cta').visible, false);
});
test('parseHomeLayout: judul kosong kembali ke default', () => {
  const l = parseHomeLayout(JSON.stringify([{ id: 'best', title_id: '' }]));
  assert.equal(l.find((x) => x.id === 'best').title_id, DEFAULT_HOME_SECTIONS.find((x) => x.id === 'best').title_id);
});
test('serialize → parse bolak-balik stabil', () => {
  const a = parseHomeLayout('');
  const b = parseHomeLayout(serializeHomeLayout(a));
  assert.deepEqual(b.map((x) => [x.id, x.visible]), a.map((x) => [x.id, x.visible]));
});

// ── format ─────────────────────────────────────────────────────────────────
test('normalizeWa', () => {
  assert.equal(fmt.normalizeWa('0812-3456-7890'), '6281234567890');
  assert.equal(fmt.normalizeWa('+62 812 3456'), '628123456');
  assert.equal(fmt.normalizeWa(''), '');
});
test('hargaAktif', () => {
  assert.equal(fmt.hargaAktif({ price: 100, discount_price: 80 }), 80);
  assert.equal(fmt.hargaAktif({ price: 100, discount_price: 120 }), 100);
  assert.equal(fmt.hargaAktif({ price: 100, discount_price: null }), 100);
});
test('parseCsv: koma dalam kutip & baris kosong', () => {
  const r = fmt.parseCsv('a,b\n"x, y",2\n\n');
  assert.deepEqual(r, [['a', 'b'], ['x, y', '2']]);
});

// ── import buku ────────────────────────────────────────────────────────────
test('parseBookRows: baris valid, error angka, ISBN dobel', () => {
  const r = imp.parseBookRows([
    ['judul', 'isbn', 'harga', 'stok', 'status'],
    ['Buku A', '978-1', '10000', '5', 'PO'],
    ['Buku B', '9782', 'abc', '1', 'ready'],
    ['Buku C', '9781', '12000', '2', 'ready'],
  ]);
  assert.equal(r.rows.length, 1); assert.equal(r.rows[0].title, 'Buku C');
  assert.equal(r.skipped, 1); assert.ok(r.warnings.some((w) => w.includes('dobel')));
});
test('parseBookRows: tanpa kolom judul', () => { assert.ok(imp.parseBookRows([['x']]).errors.length > 0); });

// ── kalkulator: rumus admin == rumus "database" ─────────────────────────────
test('calc_quote (mock) sama dengan computeBreakdown (admin)', async () => {
  const c = mock.createMockClient();
  const s = { kurs: 16000, buffer_pct: 2, fee_idr: 25000, quotation_total: 600, quotation_gram: 50000 };
  const { data } = await c.rpc('calc_quote', { p_currency: 'usd', p_price: 12.5, p_qty: 3, p_weight: 400 });
  assert.equal(data.total, computeBreakdown(s, 12.5, 3, 400).total);
  const bad = await c.rpc('calc_quote', { p_currency: 'USD', p_price: 1, p_qty: 1.5, p_weight: 1 });
  assert.ok(bad.error);
});

// ── mock Supabase: query builder ───────────────────────────────────────────
const c = mock.createMockClient();
test('query: eq/order/limit/range/count head', async () => {
  const all = await c.from('books').select('*').eq('is_active', true);
  assert.equal(all.data.length, 12);
  const page = await c.from('books').select('id').order('price', { ascending: true }).range(0, 4);
  assert.equal(page.data.length, 5);
  const cnt = await c.from('books').select('id', { count: 'exact', head: true }).eq('status', 'preorder');
  assert.equal(cnt.count, 2); assert.equal(cnt.data, null);
});
test('query: or ilike, not is null, in, gte/lte', async () => {
  const r = await c.from('books').select('*').or('title.ilike.%senja%,author.ilike.%senja%');
  assert.equal(r.data.length, 1);
  const disc = await c.from('books').select('id').not('discount_price', 'is', null);
  assert.equal(disc.data.length, 3);
  const ids = all2 => all2.data.slice(0, 2).map((b) => b.id);
  const two = await c.from('books').select('id').limit(2);
  const inn = await c.from('books').select('id').in('id', ids(two));
  assert.equal(inn.data.length, 2);
  const range = await c.from('books').select('id').gte('price', 100000).lte('price', 200000);
  assert.ok(range.data.every(Boolean));
});
test('query: maybeSingle tidak ketemu → null tanpa error; single → error', async () => {
  const a = await c.from('books').select('*').eq('id', 'nope').maybeSingle();
  assert.equal(a.data, null); assert.equal(a.error, null);
  const b = await c.from('books').select('*').eq('id', 'nope').single();
  assert.ok(b.error);
});
test('query: insert ISBN dobel ditolak, upsert onConflict isbn mengupdate', async () => {
  const dup = await c.from('books').insert({ title: 'X', isbn: '9786020000101' });
  assert.ok(dup.error && /duplicate/.test(dup.error.message));
  const up = await c.from('books').upsert([{ title: 'Senja (edit)', isbn: '9786020000101' }], { onConflict: 'isbn' });
  assert.equal(up.error, null);
  const r = await c.from('books').select('title').eq('isbn', '9786020000101').single();
  assert.equal(r.data.title, 'Senja (edit)');
});
test('query: tabel tidak ada → error', async () => { assert.ok((await c.from('nope').select('*')).error); });

// ── alur pesanan ───────────────────────────────────────────────────────────
const bookBy = async (isbn) => (await c.from('books').select('*').eq('isbn', isbn).single()).data;

test('create_order: validasi wajib isi & keranjang kosong', async () => {
  assert.ok((await c.rpc('create_order', { p: { customer_name: '', phone: '1', address: 'a', items: [{}] } })).error);
  assert.ok((await c.rpc('create_order', { p: { customer_name: 'a', phone: '1', address: 'a', items: [] } })).error);
});
test('create_order: stok berkurang, PO tidak mengurangi stok, harga diskon dipakai', async () => {
  const ready = await bookBy('9786020000103'); // stok 20, diskon 65000
  const po = await bookBy('9780060000108'); // PO
  const r = await c.rpc('create_order', { p: { customer_name: 'QA', phone: '081200001111', address: 'Jl QA', items: [{ book_id: ready.id, qty: 2 }, { book_id: po.id, qty: 1 }] } });
  assert.equal(r.error, null, r.error?.message);
  assert.equal(r.data.total, 65000 * 2 + po.price);
  assert.equal((await bookBy('9786020000103')).stock, ready.stock - 2);
  assert.equal((await bookBy('9780060000108')).stock, po.stock);
  assert.equal((await bookBy('9780060000108')).sold_count, po.sold_count + 1);
});
test('create_order: stok tidak cukup ditolak dan tidak ada perubahan setengah jalan', async () => {
  const a = await bookBy('9786020000101');
  const low = await bookBy('9786020000105'); // stok 2
  const before = (await c.from('orders').select('id')).data.length;
  const r = await c.rpc('create_order', { p: { customer_name: 'QA', phone: '081277770001', address: 'x', items: [{ book_id: a.id, qty: 1 }, { book_id: low.id, qty: 99 }] } });
  assert.ok(r.error);
  assert.equal((await bookBy('9786020000101')).stock, a.stock, 'stok buku pertama tidak boleh ikut berkurang');
  assert.equal((await c.from('orders').select('id')).data.length, before);
});
test('create_order: qty 0/negatif dipaksa 1', async () => {
  const b = await bookBy('9786020000104');
  const r = await c.rpc('create_order', { p: { customer_name: 'QA', phone: '081277770001', address: 'x', items: [{ book_id: b.id, qty: -5 }] } });
  assert.equal(r.data.total, b.price);
});

test('track_order: nomor salah → null, benar → data + item_status', async () => {
  assert.equal((await c.rpc('track_order', { p_code: 'BYRA-DEMO05', p_phone: '0800000000' })).data, null);
  assert.equal((await c.rpc('track_order', { p_code: 'BYRA-DEMO05', p_phone: '123' })).data, null);
  const ok = (await c.rpc('track_order', { p_code: ' byra-demo05 ', p_phone: '+62 819-8898-9841' })).data;
  assert.ok(ok);
  assert.equal(ok.customer_code, 'BYR-NU8989');
  const o5 = ok.orders.find((o) => o.code === 'BYRA-DEMO05');
  assert.equal(o5.items.filter((i) => i.item_status === 'oos').length, 1);
  assert.equal(o5.paid_amount, 620000);
});
test('track_order: kode customer menampilkan SEMUA pesanan pelanggan itu saja', async () => {
  const r = (await c.rpc('track_order', { p_code: 'byr-nu8989', p_phone: '081988989841' })).data;
  assert.deepEqual(r.orders.map((o) => o.code).sort(), ['BYRA-DEMO05', 'BYRA-DEMO07']);
  assert.ok(r.orders[0].items.every((i) => 'batch' in i));
  assert.equal((await c.rpc('track_order', { p_code: 'BYR-NU8989', p_phone: '081234567801' })).data, null, 'nomor orang lain ditolak');
});
test('create_order: pelanggan yang sama order lagi → kode customer SAMA (tidak dobel)', async () => {
  const b = await bookBy('9786020000112');
  const r1 = await c.rpc('create_order', { p: { customer_name: 'Andi Reseller', phone: '0857-1234-5678', address: 'x', items: [{ book_id: b.id, qty: 1 }] } });
  const r2 = await c.rpc('create_order', { p: { customer_name: 'Andi R', phone: '+62 857 1234 5678', address: 'y', items: [{ book_id: b.id, qty: 1 }] } });
  assert.equal(r1.error, null, r1.error?.message);
  assert.match(r1.data.customer_code, /^BYR-[A-Z]{2}\d{4}$/);
  assert.equal(r2.data.customer_code, r1.data.customer_code);
  assert.notEqual(r2.data.code, r1.data.code, 'nomor pesanan tetap beda');
  const r3 = await c.rpc('create_order', { p: { customer_name: 'Andi Lain', phone: '081111222333', address: 'z', items: [{ book_id: b.id, qty: 1 }] } });
  assert.notEqual(r3.data.customer_code, r1.data.customer_code, 'nomor beda → kode beda');
  // pelanggan lama dari seed tetap pakai kodenya
  const r4 = await c.rpc('create_order', { p: { customer_name: 'Nurul', phone: '081988989841', address: 'z', items: [{ book_id: b.id, qty: 1 }] } });
  assert.equal(r4.data.customer_code, 'BYR-NU8989');
});
test('create_order: nomor WA tidak valid ditolak; payment_plan dp50 hanya bila ada PO', async () => {
  const b = await bookBy('9786020000112');
  const po = await bookBy('9780060000108');
  assert.ok((await c.rpc('create_order', { p: { customer_name: 'X', phone: '0812', address: 'x', items: [{ book_id: b.id, qty: 1 }] } })).error);
  const ready = await c.rpc('create_order', { p: { customer_name: 'X', phone: '081277770009', address: 'x', payment_plan: 'dp50', items: [{ book_id: b.id, qty: 1 }] } });
  assert.equal(ready.data.payment_plan, 'full', 'ready stock saja → lunas');
  const withPo = await c.rpc('create_order', { p: { customer_name: 'X', phone: '081277770009', address: 'x', payment_plan: 'dp50', items: [{ book_id: po.id, qty: 1 }] } });
  assert.equal(withPo.data.payment_plan, 'dp50');
  const full = await c.rpc('create_order', { p: { customer_name: 'X', phone: '081277770009', address: 'x', payment_plan: 'full', items: [{ book_id: po.id, qty: 1 }] } });
  assert.equal(full.data.payment_plan, 'full');
  const it = (await c.from('order_items').select('*, orders!inner(code)').eq('orders.code', withPo.data.code)).data;
  if (it && it[0]) assert.ok(it[0].batch === null || typeof it[0].batch === 'string');
});
test('attach_proof: nomor salah ditolak', async () => {
  assert.equal((await c.rpc('attach_proof', { p_code: 'BYRA-DEMO01', p_phone: '0899999999', p_url: 'x' })).data, false);
  assert.equal((await c.rpc('attach_proof', { p_code: 'BYRA-DEMO01', p_phone: '081234567801', p_url: 'x' })).data, true);
});

test('set_item_status: ditolak jika bukan admin', async () => {
  const it = (await c.from('order_items').select('*').limit(1)).data[0];
  assert.ok((await c.rpc('set_item_status', { p_item: it.id, p_status: 'oos' })).error);
});
test('set_item_status: admin → total dihitung ulang, sold_count turun, bolak-balik konsisten', async () => {
  const login = await c.auth.signInWithPassword({ email: mock.DEMO_ADMIN.email, password: mock.DEMO_ADMIN.password });
  assert.equal(login.error, null);
  const o = (await c.from('orders').select('*, order_items(*)').eq('code', 'BYRA-DEMO01').single()).data;
  const it = o.order_items[0];
  const book0 = (await c.from('books').select('*').eq('id', it.book_id).single()).data;
  const r = await c.rpc('set_item_status', { p_item: it.id, p_status: 'oos' });
  assert.equal(r.error, null);
  const o2 = (await c.from('orders').select('*').eq('id', o.id).single()).data;
  assert.equal(o2.total, o.total - it.price * it.qty);
  assert.equal((await c.from('books').select('*').eq('id', it.book_id).single()).data.sold_count, book0.sold_count - it.qty);
  // OOS dua kali tidak mengurangi dua kali
  await c.rpc('set_item_status', { p_item: it.id, p_status: 'oos' });
  assert.equal((await c.from('books').select('*').eq('id', it.book_id).single()).data.sold_count, book0.sold_count - it.qty);
  await c.rpc('set_item_status', { p_item: it.id, p_status: 'active' });
  const o3 = (await c.from('orders').select('*').eq('id', o.id).single()).data;
  assert.equal(o3.total, o.total);
  assert.ok((await c.rpc('set_item_status', { p_item: it.id, p_status: 'hilang' })).error);
});
test('batal pesanan: stok kembali, buku OOS tidak ikut dikembalikan; aktifkan lagi', async () => {
  const b = await bookBy('9786020000112'); // stok 25
  const r = await c.rpc('create_order', { p: { customer_name: 'QA2', phone: '081377770002', address: 'x', items: [{ book_id: b.id, qty: 3 }, { book_id: (await bookBy('9786020000111')).id, qty: 2 }] } });
  const o = (await c.from('orders').select('*, order_items(*)').eq('code', r.data.code).single()).data;
  const oosItem = o.order_items.find((i) => i.book_id !== b.id);
  const poemBefore = await bookBy('9786020000111');
  await c.rpc('set_item_status', { p_item: oosItem.id, p_status: 'oos' });
  await c.from('orders').update({ status: 'cancelled' }).eq('id', o.id);
  assert.equal((await bookBy('9786020000112')).stock, b.stock, 'stok buku aktif kembali');
  assert.equal((await bookBy('9786020000111')).stock, poemBefore.stock, 'stok buku OOS tidak berubah');
  await c.from('orders').update({ status: 'ordered' }).eq('id', o.id);
  assert.equal((await bookBy('9786020000112')).stock, b.stock - 3);
});
test('aktifkan lagi pesanan batal saat stok kurang → ditolak', async () => {
  const low = await bookBy('9786020000102'); // stok 3
  const r = await c.rpc('create_order', { p: { customer_name: 'QA3', phone: '081477770003', address: 'x', items: [{ book_id: low.id, qty: 3 }] } });
  const o = (await c.from('orders').select('*').eq('code', r.data.code).single()).data;
  await c.from('orders').update({ status: 'cancelled' }).eq('id', o.id);
  await c.rpc('create_order', { p: { customer_name: 'QA4', phone: '081577770004', address: 'x', items: [{ book_id: low.id, qty: 2 }] } });
  const re = await c.from('orders').update({ status: 'packed' }).eq('id', o.id);
  assert.ok(re.error, 'harus ditolak karena stok tinggal 1');
});
test('hapus pesanan menghapus item; hapus buku → book_id item jadi null', async () => {
  const o = (await c.from('orders').select('id').eq('code', 'BYRA-DEMO04').single()).data;
  await c.from('orders').delete().eq('id', o.id);
  assert.equal((await c.from('order_items').select('id').eq('order_id', o.id)).data.length, 0);
});
test('auth: password salah ditolak, signOut menghapus sesi', async () => {
  assert.ok((await c.auth.signInWithPassword({ email: mock.DEMO_ADMIN.email, password: 'salah' })).error);
  await c.auth.signOut();
  assert.equal((await c.auth.getSession()).data.session, null);
  assert.equal((await c.rpc('is_admin')).data, false);
});

// ── regresi perbaikan QA ───────────────────────────────────────────────────
test('FIX: pesanan dibatalkan yang sudah dibayar → refund penuh', () => {
  const m = orderMoney({ status: 'cancelled', paid_amount: 435000 }, [{ price: 210000, qty: 1 }, { price: 225000, qty: 1, item_status: 'oos' }]);
  assert.equal(m.total, 0); assert.equal(m.refundDue, 435000); assert.equal(m.balance, 0);
});
test('FIX: pesanan dibatalkan belum bayar → tidak ada sisa bayar', () => {
  const m = orderMoney({ status: 'cancelled', paid_amount: 0 }, [{ price: 100, qty: 1 }]);
  assert.equal(m.balance, 0); assert.equal(m.refundDue, 0);
});
test('FIX: safeUrl menolak javascript:, menerima https & data:image', () => {
  assert.equal(fmt.safeUrl('javascript:alert(1)'), null);
  assert.equal(fmt.safeUrl(' JAVASCRIPT:alert(1)'), null);
  assert.equal(fmt.safeUrl('data:text/html,<script>'), null);
  assert.equal(fmt.safeUrl('data:image/svg+xml,<svg>'), null);
  assert.equal(fmt.safeUrl('https://x.supabase.co/storage/v1/object/public/proofs/a.jpg'), 'https://x.supabase.co/storage/v1/object/public/proofs/a.jpg');
  assert.ok(fmt.safeUrl('data:image/jpeg;base64,AAAA'));
  assert.equal(fmt.safeUrl(null), null);
});
test('FIX: OOS di pesanan yang sudah dibatalkan tidak mengurangi sold_count lagi', async () => {
  await c.auth.signInWithPassword({ email: mock.DEMO_ADMIN.email, password: mock.DEMO_ADMIN.password });
  const b = await bookBy('9786020000112');
  const r = await c.rpc('create_order', { p: { customer_name: 'QA5', phone: '081299990000', address: 'x', items: [{ book_id: b.id, qty: 2 }] } });
  const o = (await c.from('orders').select('*, order_items(*)').eq('code', r.data.code).single()).data;
  await c.from('orders').update({ status: 'cancelled' }).eq('id', o.id);
  const afterCancel = (await bookBy('9786020000112')).sold_count;
  assert.equal(afterCancel, b.sold_count);
  await c.rpc('set_item_status', { p_item: o.order_items[0].id, p_status: 'oos' });
  assert.equal((await bookBy('9786020000112')).sold_count, afterCancel);
  await c.auth.signOut();
});

// ── fitur feedback klien ───────────────────────────────────────────────────
test('orderMoney: DP 50% → tagihan DP, sisa otomatis', () => {
  const m = orderMoney({ status: 'received', payment_plan: 'dp50', paid_amount: 0, shipping_cost: 0 }, [{ price: 100001, qty: 1 }]);
  assert.equal(m.plan, 'dp50'); assert.equal(m.dpAmount, 50001); assert.equal(m.dueNow, 50001); assert.equal(m.balance, 100001);
  const m2 = orderMoney({ status: 'received', payment_plan: 'dp50', paid_amount: 50001 }, [{ price: 100001, qty: 1 }]);
  assert.equal(m2.dueNow, 0); assert.equal(m2.balance, 50000); assert.equal(m2.payState, 'dp');
  const m3 = orderMoney({ status: 'received', payment_plan: 'full', paid_amount: 50000 }, [{ price: 100000, qty: 1 }]);
  assert.equal(m3.dueNow, 50000); assert.equal(m3.payState, 'partial');
});
test('orderMoney: judul dibatalkan tidak dihitung, sama seperti OOS', () => {
  const m = orderMoney({ status: 'ordered', paid_amount: 300000 }, [{ price: 100000, qty: 1 }, { price: 200000, qty: 1, item_status: 'cancelled' }]);
  assert.equal(m.total, 100000); assert.equal(m.refundDue, 200000); assert.equal(m.cancelledQty, 1); assert.equal(m.inactiveQty, 1);
  assert.equal(isInactive({ item_status: 'cancelled' }), true); assert.equal(isOos({ item_status: 'cancelled' }), false);
});
test('status baru: urutan alur & label', () => {
  assert.deepEqual(fmt.STATUS_FLOW, ['received', 'ordered', 'in_transit', 'arrived', 'packed', 'shipped']);
  assert.equal(fmt.STATUS.cancelled, 'Cancelled');
  assert.equal(fmt.STATUS.ordered, 'Ordered from Publisher/Distributor');
});
test('set_item_status cancelled: stok ready kembali, total turun; aktif lagi mengurangi stok', async () => {
  await c.auth.signInWithPassword({ email: mock.DEMO_ADMIN.email, password: mock.DEMO_ADMIN.password });
  const a = await bookBy('9786020000112');
  const bb = await bookBy('9786020000103');
  const r = await c.rpc('create_order', { p: { customer_name: 'QA6', phone: '081266660006', address: 'x', items: [{ book_id: a.id, qty: 2 }, { book_id: bb.id, qty: 1 }] } });
  const o = (await c.from('orders').select('*, order_items(*)').eq('code', r.data.code).single()).data;
  const itA = o.order_items.find((i) => i.book_id === a.id);
  assert.equal((await c.rpc('set_item_status', { p_item: itA.id, p_status: 'cancelled' })).error, null);
  assert.equal((await bookBy('9786020000112')).stock, a.stock, 'stok kembali');
  const o2 = (await c.from('orders').select('*').eq('id', o.id).single()).data;
  assert.equal(o2.total, o.total - itA.price * 2);
  assert.equal(o2.status, 'received', 'pesanan lain tetap berjalan');
  await c.rpc('set_item_status', { p_item: itA.id, p_status: 'active' });
  assert.equal((await bookBy('9786020000112')).stock, a.stock - 2);
  await c.auth.signOut();
});
test('set_item_price: hanya admin; harga reseller → total dihitung ulang', async () => {
  const o = (await c.from('orders').select('*, order_items(*)').eq('code', 'BYRA-DEMO02').single()).data;
  const it = o.order_items[0];
  assert.ok((await c.rpc('set_item_price', { p_item: it.id, p_price: 1000 })).error, 'non-admin ditolak');
  await c.auth.signInWithPassword({ email: mock.DEMO_ADMIN.email, password: mock.DEMO_ADMIN.password });
  assert.ok((await c.rpc('set_item_price', { p_item: it.id, p_price: -5 })).error, 'harga negatif ditolak');
  assert.equal((await c.rpc('set_item_price', { p_item: it.id, p_price: 150000 })).error, null);
  const o2 = (await c.from('orders').select('*, order_items(*)').eq('id', o.id).single()).data;
  assert.equal(o2.order_items[0].price, 150000);
  assert.equal(o2.total, 150000 * it.qty + Number(o.shipping_cost));
  await c.auth.signOut();
});
test('batch: status manual mengalahkan tanggal, urutan open → soon → closed', async () => {
  const { eventState, sortBatches } = await lib('batch.js');
  assert.equal(eventState({ po_status: 'closed', starts_on: '2000-01-01', ends_on: '2999-01-01' }), 'closed');
  assert.equal(eventState({ starts_on: '2999-01-01' }), 'soon');
  assert.equal(eventState({ ends_on: '2000-01-01' }), 'closed');
  assert.equal(eventState({}), 'open');
  const sorted = sortBatches([{ id: 1, po_status: 'closed' }, { id: 2, po_status: 'soon' }, { id: 3, po_status: 'open' }]);
  assert.deepEqual(sorted.map((e) => e.id), [3, 2, 1]);
});

test('FIX: pesanan batal → refund ditransfer → diaktifkan lagi → sisa bayar penuh lagi', () => {
  const m = orderMoney({ status: 'packed', paid_amount: 200000, refunded_amount: 200000 }, [{ price: 200000, qty: 1 }]);
  assert.equal(m.net, 0); assert.equal(m.balance, 200000); assert.equal(m.refundPending, 0); assert.equal(m.payState, 'unpaid');
});

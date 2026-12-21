export const rupiah = (n) => 'Rp' + Number(n || 0).toLocaleString('id-ID');

export function dbError(message) {
  const m = String(message || '');
  if (/permission denied/i.test(m)) {
    return 'Akses database ditolak. Jalankan file supabase/migrations/003_grants_dan_stok.sql di Supabase → SQL Editor, lalu refresh halaman.';
  }
  if (/relation .* does not exist/i.test(m)) {
    return 'Tabel database belum dibuat. Jalankan file supabase/schema.sql di Supabase → SQL Editor.';
  }
  return m;
}

const locale = (lang) => (lang === 'en' ? 'en-GB' : 'id-ID');

export const tanggal = (d, lang = 'id') =>
  d ? new Date(d).toLocaleDateString(locale(lang), { day: 'numeric', month: 'short', year: 'numeric' }) : '';

export const tanggalJam = (d, lang = 'id') =>
  d
    ? new Date(d).toLocaleString(locale(lang), {
        day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
      })
    : '';

// Status pesanan (urut sesuai alur PO). Label memakai istilah dari klien.
export const STATUS = {
  received: 'Order Received',
  ordered: 'Ordered from Publisher/Distributor',
  in_transit: 'In Transit',
  arrived: 'Arrived at Warehouse',
  packed: 'Packed',
  shipped: 'Shipped',
  cancelled: 'Cancelled',
};

export const STATUS_FLOW = ['received', 'ordered', 'in_transit', 'arrived', 'packed', 'shipped'];
// pesanan yang dihitung sebagai penjualan (semua kecuali dibatalkan)
export const STATUS_PAID = STATUS_FLOW;

// status lama (sebelum migrasi 006) → status baru, dipakai import order lama
export const LEGACY_STATUS = {
  menunggu_pembayaran: 'received', dibayar: 'received', diproses: 'ordered',
  dikirim: 'shipped', selesai: 'shipped', dibatalkan: 'cancelled',
};

export const hargaAktif = (b) =>
  b.discount_price && Number(b.discount_price) < Number(b.price) ? Number(b.discount_price) : Number(b.price);

export function normalizeWa(n) {
  let d = String(n || '').replace(/\D/g, '');
  if (d.startsWith('0')) d = '62' + d.slice(1);
  return d;
}

export const waLink = (number, text) =>
  `https://wa.me/${normalizeWa(number)}?text=${encodeURIComponent(text)}`;

export function downloadCsv(filename, rows) {
  const esc = (v) => {
    const s = v == null ? '' : String(v);
    return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const csv = rows.map((r) => r.map(esc).join(',')).join('\n');
  const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}

export function parseCsv(text) {
  const rows = [];
  let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === ',' || c === ';') { row.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cur); cur = '';
      if (row.some((x) => x.trim() !== '')) rows.push(row);
      row = [];
    } else cur += c;
  }
  row.push(cur);
  if (row.some((x) => x.trim() !== '')) rows.push(row);
  return rows;
}

/** URL dari pengguna (mis. bukti transfer) hanya boleh http(s) — cegah link "javascript:" berbahaya. */
export const safeUrl = (u) => {
  const v = String(u || '').trim();
  // http(s) untuk Supabase Storage; data:image/(png|jpeg|webp|gif) hanya dipakai mode demo lokal
  return /^https?:\/\//i.test(v) || /^data:image\/(png|jpe?g|webp|gif);/i.test(v) ? v : null;
};

/** Nomor WA dianggap valid jika minimal 9 angka — kalau tidak, tombol WA disembunyikan. */
export const hasWa = (n) => normalizeWa(n).length >= 9;

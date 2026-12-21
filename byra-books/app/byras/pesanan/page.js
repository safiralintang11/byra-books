'use client';
import { Suspense, useEffect, useState, useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { rupiah, tanggalJam, STATUS, waLink, dbError, safeUrl } from '@/lib/format';
import { IconSearch, IconChevronDown, IconWhatsApp, IconReceipt, IconUpload } from '@/components/Icons';
import { orderMoney, itemStatus, isInactive, PAYMENT_PLANS, PAY_STATE_LABEL } from '@/lib/orderMoney';

const MONEY_FILTERS = [
  ['', 'Semua pembayaran'],
  ['unpaid', 'Belum bayar sama sekali'],
  ['dp', 'DP masuk, belum lunas'],
  ['balance', 'Masih ada sisa bayar'],
  ['refund', 'Perlu refund'],
  ['oos', 'Ada buku OOS / dibatalkan'],
];

const ITEM_STATUS = {
  active: 'Aktif',
  oos: 'Out of stock (refund)',
  cancelled: 'Dibatalkan',
};

const ITEM_CONFIRM = {
  oos: (t) => `Tandai "${t}" sebagai OUT OF STOCK?\n\nBuku tidak dihitung lagi di total pesanan. Jika pelanggan sudah membayar lebih, selisihnya menjadi refund.`,
  cancelled: (t) => `Batalkan judul "${t}" dari pesanan ini?\n\nBuku tidak dihitung lagi di total dan stok ready dikembalikan. Pesanan lainnya tetap berjalan.`,
};

function Pesanan() {
  const sp = useSearchParams();
  const [orders, setOrders] = useState([]);
  const [status, setStatus] = useState('');
  const [q, setQ] = useState(sp.get('q') || '');
  const [open, setOpen] = useState(null);
  const [msg, setMsg] = useState('');
  const [money, setMoney] = useState('');
  const [busyItem, setBusyItem] = useState(null);

  const load = useCallback(async () => {
    let query = supabase.from('orders').select('*, order_items(*)').order('created_at', { ascending: false }).limit(300);
    if (status) query = query.eq('status', status);
    const s = q.replace(/[,()%"]/g, ' ').trim();
    if (s) query = query.or(`customer_code.ilike.%${s}%,code.ilike.%${s}%,customer_name.ilike.%${s}%,phone.ilike.%${s}%`);
    const { data, error } = await query;
    if (error) setMsg(dbError(error.message));
    setOrders(data || []);
  }, [status, q]);

  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);

  const update = async (o, patch) => {
    const { error } = await supabase.from('orders').update(patch).eq('id', o.id);
    if (error) { setMsg(dbError(error.message)); return; }
    setMsg('Tersimpan ✔');
    load();
  };

  const setItemStatus = async (item, next) => {
    if (next === itemStatus(item)) return;
    if (ITEM_CONFIRM[next] && !confirm(ITEM_CONFIRM[next](item.title))) { load(); return; }
    setBusyItem(item.id);
    const { error } = await supabase.rpc('set_item_status', { p_item: item.id, p_status: next });
    setBusyItem(null);
    if (error) { setMsg(dbError(error.message)); load(); return; }
    setMsg(`"${item.title}" → ${ITEM_STATUS[next]} ✔ Total pesanan sudah dihitung ulang.`);
    load();
  };

  const setItemPrice = async (item, value) => {
    const price = Number(value);
    if (!Number.isFinite(price) || price < 0) { setMsg('Harga tidak valid.'); load(); return; }
    if (price === Number(item.price)) return;
    setBusyItem(item.id);
    const { error } = await supabase.rpc('set_item_price', { p_item: item.id, p_price: price });
    setBusyItem(null);
    if (error) { setMsg(dbError(error.message)); load(); return; }
    setMsg(`Harga "${item.title}" diubah jadi ${rupiah(price)} ✔`);
    load();
  };

  const waCustomer = (o) => {
    const m = orderMoney(o, o.order_items);
    const gone = o.order_items.filter(isInactive);
    let text = `Halo kak ${o.customer_name}, update pesanan Byra Books (kode customer *${o.customer_code || o.code}*): status *${STATUS[o.status] || o.status}*.`;
    if (o.tracking_number) text += ` No. resi ${o.courier || ''}: ${o.tracking_number}.`;
    if (gone.length) text += `\n\nMohon maaf, buku berikut tidak dapat kami proses: ${gone.map((i) => `${i.title} (${i.qty}x, ${itemStatus(i) === 'oos' ? 'out of stock' : 'dibatalkan'})`).join(', ')}.`;
    text += `\n\nTotal pesanan: ${rupiah(m.total)}\nSudah dibayar: ${rupiah(m.paid)}`;
    if (m.dueNow > 0 && m.plan === 'dp50') text += `\nDP 50% yang perlu dibayar: *${rupiah(m.dueNow)}*`;
    if (m.balance > 0) text += `\nSisa pembayaran: *${rupiah(m.balance)}*`;
    if (m.refundPending > 0) text += `\nRefund untuk kakak: *${rupiah(m.refundPending)}* (mohon kirim nomor rekening untuk refund ya)`;
    else if (m.refundDue > 0) text += `\nRefund ${rupiah(m.refundDue)} sudah kami transfer.`;
    text += `\n\nCek detail di halaman Lacak Pesanan dengan kode customer ${o.customer_code || o.code} ya.`;
    return waLink(o.phone, text);
  };

  const shown = orders.filter((o) => {
    if (!money) return true;
    const m = orderMoney(o, o.order_items);
    if (money === 'unpaid') return m.payState === 'unpaid' && m.total > 0;
    if (money === 'dp') return m.paid > 0 && m.balance > 0 && !m.cancelled;
    if (money === 'balance') return m.balance > 0 && !m.cancelled;
    if (money === 'refund') return m.refundPending > 0;
    if (money === 'oos') return m.inactiveQty > 0;
    return true;
  });

  return (
    <>
      <div className="row between" style={{ marginBottom: 4 }}>
        <div>
          <h1>Pesanan</h1>
          <p className="muted" style={{ margin: 0 }}>Klik pesanan untuk melihat detail, mengubah status, harga, pembayaran, dan mengabari pelanggan.</p>
        </div>
        <Link href="/byras/pesanan/import" className="btn btn-ghost btn-sm">
          <IconUpload width={16} height={16} /> Import order lama
        </Link>
      </div>

      <div className="card" style={{ padding: 16, marginBottom: 16 }}>
        <div className="row">
          <div className="search-box" style={{ maxWidth: 360 }}>
            <IconSearch width={17} height={17} />
            <input placeholder="Cari kode customer / no. pesanan / nama / WA" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cari pesanan" />
          </div>
          <select style={{ maxWidth: 240 }} value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter status">
            <option value="">Semua status</option>
            {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <select style={{ maxWidth: 230 }} value={money} onChange={(e) => setMoney(e.target.value)} aria-label="Filter pembayaran">
            {MONEY_FILTERS.map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <span className="muted" style={{ fontSize: '.82rem', fontWeight: 700, marginLeft: 'auto' }}>{shown.length} pesanan</span>
        </div>
      </div>

      {msg && <div className={`alert ${msg.includes('✔') ? 'ok' : ''}`}>{msg}</div>}

      {shown.map((o) => { const m = orderMoney(o, o.order_items); return (
        <div className="card" key={o.id} style={{ marginBottom: 10, padding: 18 }}>
          <div
            className="row between"
            style={{ cursor: 'pointer', gap: 10 }}
            onClick={() => setOpen(open === o.id ? null : o.id)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setOpen(open === o.id ? null : o.id); }}
          >
            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <span className="stat-icon" style={{ width: 38, height: 38, borderRadius: 11 }}><IconReceipt width={18} height={18} /></span>
              <div>
                <b className="cust-code">{o.customer_code || '—'}</b> · {o.customer_name}
                <div className="muted" style={{ fontSize: '.78rem' }}>No. pesanan {o.code} · {tanggalJam(o.created_at)}</div>
              </div>
            </div>
            <div className="row" style={{ gap: 8 }}>
              <b>{rupiah(m.total)}</b>
              <span className={`status st-${o.status}`}>{STATUS[o.status] || o.status}</span>
              {!m.cancelled && <span className={`badge pay-${m.payState}`}>{m.plan === 'dp50' && m.payState !== 'paid' ? 'DP 50% · ' : ''}{PAY_STATE_LABEL[m.payState]}</span>}
              {o.proof_url && <span title="Ada bukti bayar" className="badge b-new">Bukti</span>}
              {m.inactiveQty > 0 && <span className="badge b-oos" title="Ada buku OOS / dibatalkan">OOS/Batal {m.inactiveQty}</span>}
              {m.refundPending > 0 && <span className="badge b-refund" title="Refund belum ditransfer">Refund {rupiah(m.refundPending)}</span>}
              {m.balance > 0 && m.paid > 0 && !m.cancelled && <span className="badge b-balance" title="Sisa pembayaran">Sisa {rupiah(m.balance)}</span>}
              <IconChevronDown
                width={18}
                height={18}
                style={{ transform: open === o.id ? 'rotate(180deg)' : 'none', transition: 'transform .2s' }}
              />
            </div>
          </div>

          {open === o.id && (
            <div style={{ marginTop: 16, paddingTop: 16, borderTop: '1px dashed var(--line-strong)' }}>
              <div className="grid grid-2" style={{ marginBottom: 12 }}>
                <p style={{ margin: 0 }}>
                  <b>Kode customer:</b> {o.customer_code || '—'} <span className="muted">(dipakai pelanggan untuk lacak semua pesanannya)</span><br />
                  <b>WhatsApp:</b> {o.phone}{o.email && ` · ${o.email}`}<br />
                  <b>Alamat:</b> {o.address}, {o.city}<br />
                  <b>Ekspedisi:</b> {o.courier}{o.notes && <><br /><b>Catatan:</b> {o.notes}</>}
                </p>
                {o.admin_note && <p style={{ margin: 0 }}><b>Catatan admin:</b> {o.admin_note}</p>}
              </div>

              <div className="table-wrap" style={{ marginBottom: 6 }}>
                <table className="order-items-admin">
                  <thead>
                    <tr>
                      <th>Buku</th><th>Qty</th>
                      <th style={{ textAlign: 'right' }}>Harga satuan (bisa diubah)</th>
                      <th style={{ textAlign: 'right' }}>Jumlah</th>
                      <th>Status buku</th>
                    </tr>
                  </thead>
                  <tbody>
                    {o.order_items.map((i) => {
                      const st = itemStatus(i);
                      return (
                        <tr key={i.id} className={st !== 'active' ? 'is-oos' : ''}>
                          <td>
                            <span className="item-title">{i.title}</span>{' '}
                            {i.is_preorder && <span className="badge b-po">PO</span>}{' '}
                            {st === 'oos' && <span className="badge b-oos">OUT OF STOCK · refund</span>}
                            {st === 'cancelled' && <span className="badge b-oos">DIBATALKAN</span>}
                            {i.batch && <div className="muted" style={{ fontSize: '.74rem' }}>{i.batch}</div>}
                          </td>
                          <td>{i.qty}</td>
                          <td style={{ textAlign: 'right' }}>
                            <input
                              type="number"
                              min="0"
                              className="price-input"
                              aria-label={`Harga satuan ${i.title}`}
                              key={`price-${i.id}-${i.price}`}
                              defaultValue={Number(i.price) || 0}
                              disabled={busyItem === i.id}
                              onBlur={(e) => setItemPrice(i, e.target.value)}
                              onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
                            />
                          </td>
                          <td style={{ textAlign: 'right' }} className="item-price">{rupiah(i.price * i.qty)}</td>
                          <td>
                            <select
                              aria-label={`Status buku ${i.title}`}
                              key={`st-${i.id}-${st}`}
                              defaultValue={st}
                              disabled={busyItem === i.id}
                              onChange={(e) => setItemStatus(i, e.target.value)}
                              className={`item-status-select st-item-${st}`}
                            >
                              {Object.entries(ITEM_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                            </select>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p className="muted" style={{ fontSize: '.76rem', margin: '0 0 12px' }}>
                Ubah harga untuk reseller/harga khusus (tekan Enter atau klik di luar kolom). <b>OOS</b> = barang tidak didapat (stok tidak berubah). <b>Dibatalkan</b> = judul dibatalkan (stok ready dikembalikan).
              </p>

              <div className="money-grid">
                <div className="money-box"><span>Total awal</span><b>{rupiah(m.gross)}</b></div>
                <div className="money-box oos"><span>Buku OOS / batal</span><b>{m.oosAmount ? `− ${rupiah(m.oosAmount)}` : '—'}</b></div>
                <div className="money-box total"><span>Total pesanan</span><b>{rupiah(m.total)}</b><small>{m.cancelled ? 'pesanan dibatalkan → semua pembayaran direfund' : `termasuk ongkir ${rupiah(m.shipping)}`}</small></div>
                <div className="money-box total">
                  <span>{m.plan === 'dp50' ? 'Tagihan DP 50%' : 'Tagihan (lunas)'}</span><b>{rupiah(m.dpAmount)}</b>
                  <small>{m.dueNow > 0 ? `kurang ${rupiah(m.dueNow)}` : m.total > 0 ? 'sudah terpenuhi ✔' : '—'}</small>
                </div>
                <div className="money-box paid"><span>Sudah dibayar</span><b>{rupiah(m.paid)}</b></div>
                <div className="money-box balance"><span>Sisa pembayaran (otomatis)</span><b>{rupiah(m.balance)}</b></div>
                {m.refundDue > 0 && (
                  <div className="money-box refund">
                    <span>Refund ke pelanggan</span><b>{rupiah(m.refundDue)}</b>
                    <small>{m.refundPending > 0 ? `Belum ditransfer ${rupiah(m.refundPending)}` : 'Sudah ditransfer ✔'}</small>
                  </div>
                )}
              </div>

              <div className="grid grid-3" style={{ margin: '14px 0' }}>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label>Sistem pembayaran</label>
                  <select value={m.plan} onChange={(e) => update(o, { payment_plan: e.target.value })}>
                    {Object.entries(PAYMENT_PLANS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </div>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label>DP / pembayaran masuk (Rp)</label>
                  <input
                    type="number"
                    min="0"
                    key={`paid-${o.id}-${o.paid_amount}`}
                    defaultValue={Number(o.paid_amount) || 0}
                    onBlur={(e) => Number(e.target.value) !== Number(o.paid_amount || 0) && update(o, { paid_amount: Math.max(Number(e.target.value) || 0, 0) })}
                  />
                  <div className="row" style={{ gap: 6, marginTop: 6 }}>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => update(o, { paid_amount: Math.ceil(m.total / 2), payment_plan: 'dp50' })}>DP 50% ({rupiah(Math.ceil(m.total / 2))})</button>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => update(o, { paid_amount: m.total })}>Lunas ({rupiah(m.total)})</button>
                  </div>
                </div>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label>Refund yang sudah ditransfer (Rp)</label>
                  <input
                    type="number"
                    min="0"
                    key={`ref-${o.id}-${o.refunded_amount}`}
                    defaultValue={Number(o.refunded_amount) || 0}
                    onBlur={(e) => Number(e.target.value) !== Number(o.refunded_amount || 0) && update(o, { refunded_amount: Math.max(Number(e.target.value) || 0, 0) })}
                  />
                  {m.refundPending > 0 && (
                    <div className="row" style={{ gap: 6, marginTop: 6 }}>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => update(o, { refunded_amount: m.refundDue })}>Tandai refund sudah ditransfer</button>
                    </div>
                  )}
                </div>
              </div>

              {o.proof_url && (safeUrl(o.proof_url)
                ? <p><a href={safeUrl(o.proof_url)} target="_blank" rel="noreferrer">Lihat bukti pembayaran</a></p>
                : <p className="alert error">Link bukti pembayaran tidak valid — minta pelanggan mengunggah ulang.</p>)}

              <div className="grid grid-3">
                <div><label>Status pesanan</label>
                  <select value={o.status} onChange={(e) => update(o, { status: e.target.value })}>
                    {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select></div>
                <div><label>Ongkir (Rp)</label>
                  <input
                    type="number"
                    min="0"
                    key={`ship-${o.id}-${o.shipping_cost}`}
                    defaultValue={o.shipping_cost}
                    onBlur={(e) => {
                      const v = Math.max(Number(e.target.value) || 0, 0);
                      if (v !== Number(o.shipping_cost)) update(o, { shipping_cost: v, total: Number(o.subtotal) + v });
                    }}
                  /></div>
                <div><label>No. resi</label>
                  <input defaultValue={o.tracking_number || ''} onBlur={(e) => e.target.value !== (o.tracking_number || '') && update(o, { tracking_number: e.target.value || null })} /></div>
              </div>

              <div className="field" style={{ marginTop: 10 }}><label>Catatan admin (internal)</label>
                <input defaultValue={o.admin_note || ''} onBlur={(e) => e.target.value !== (o.admin_note || '') && update(o, { admin_note: e.target.value || null })} /></div>

              <div className="row">
                <a className="btn btn-sky btn-sm" href={waCustomer(o)} target="_blank" rel="noreferrer">
                  <IconWhatsApp width={16} height={16} /> Kabari pelanggan
                </a>
                <span className="muted" style={{ fontSize: '.76rem' }}>Status &quot;Cancelled&quot; membatalkan seluruh pesanan dan mengembalikan stok. Untuk membatalkan satu judul saja, ubah status bukunya.</span>
              </div>
            </div>
          )}
        </div>
      ); })}

      {shown.length === 0 && <p className="muted">Belum ada pesanan.</p>}
    </>
  );
}

export default function Page() {
  return <Suspense fallback={<p className="muted">Memuat…</p>}><Pesanan /></Suspense>;
}

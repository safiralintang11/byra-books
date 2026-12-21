'use client';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { useCart } from '@/lib/cart';
import { useSettings } from '@/lib/useSettings';
import { useI18n } from '@/lib/i18n';
import { rupiah, tanggalJam, STATUS_FLOW, waLink, safeUrl, hasWa } from '@/lib/format';
import JoinGroup from '@/components/JoinGroup';
import { orderMoney, itemStatus, isInactive } from '@/lib/orderMoney';
import Loading from '@/components/Loading';
import {
  IconSearch, IconTruck, IconMapPin, IconCreditCard, IconWhatsApp, IconCheck, IconCart, IconBook,
} from '@/components/Icons';

const NO_BATCH = '__none__';

function OrderCard({ order, items, phone, s, t, lang, onReload, onMsg, isNew }) {
  const router = useRouter();
  const { add } = useCart();
  const [busy, setBusy] = useState(false);
  const m = orderMoney(order, order.items);
  const idx = STATUS_FLOW.indexOf(order.status);

  const upload = async (file) => {
    if (!file) return;
    setBusy(true);
    const ext = (file.name.split('.').pop() || 'jpg').toLowerCase();
    const path = `${order.code}-${Date.now()}.${ext}`;
    const up = await supabase.storage.from('proofs').upload(path, file, { upsert: false });
    if (up.error) { setBusy(false); onMsg(up.error.message); return; }
    const url = supabase.storage.from('proofs').getPublicUrl(path).data.publicUrl;
    const { data } = await supabase.rpc('attach_proof', { p_code: order.code, p_phone: phone, p_url: url });
    setBusy(false);
    if (data) { onReload(); onMsg(t('track.proofSent')); } else onMsg(t('track.proofFailed'));
  };

  const orderAgain = async () => {
    setBusy(true);
    const ids = [...new Set(order.items.map((i) => i.book_id).filter(Boolean))];
    const { data } = ids.length ? await supabase.from('books').select('*').in('id', ids).eq('is_active', true) : { data: [] };
    const map = Object.fromEntries((data || []).map((b) => [b.id, b]));
    let added = 0;
    let skipped = 0;
    order.items.forEach((i) => {
      const b = map[i.book_id];
      if (!b) { skipped += 1; return; }
      add(b, i.qty);
      added += 1;
    });
    setBusy(false);
    if (added === 0) { onMsg(t('track.orderAgainEmpty')); return; }
    if (skipped > 0) sessionStorage.setItem('byra_reorder_note', t('track.orderAgainPartial', { count: skipped }));
    router.push('/keranjang');
  };

  return (
    <div className={`card order-block ${isNew ? 'is-new' : ''}`}>
      <div className="order-block-head">
        <div>
          <b>{t('track.orderNo', { code: order.code })}</b>
          <div className="muted" style={{ fontSize: '.8rem' }}>{tanggalJam(order.created_at, lang)}</div>
        </div>
        <div className="row" style={{ gap: 6 }}>
          {!m.cancelled && <span className={`badge pay-${m.payState}`}>{m.plan === 'dp50' ? t('track.planDp') : t('track.planFull')}</span>}
          <span className={`status st-${order.status}`}>{t(`status.${order.status}`)}</span>
        </div>
      </div>

      {order.status !== 'cancelled' ? (
        <div className="timeline compact">
          {STATUS_FLOW.map((st, i) => (
            <div key={st} className={`step ${i < idx ? 'done' : i === idx ? 'now' : ''}`}>{t(`status.${st}`)}</div>
          ))}
        </div>
      ) : <p className="muted">{t('track.orderCancelled')}</p>}

      {order.tracking_number && (
        <div className="alert info" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <IconTruck width={17} height={17} />
          {t('track.resi', { courier: order.courier || '' })} <b>{order.tracking_number}</b>
        </div>
      )}

      <div className="track-items">
        {items.map((i, k) => {
          const st = itemStatus(i);
          return (
            <div key={k} className={`track-item ${st !== 'active' ? 'is-oos' : ''}`}>
              {i.cover_url
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={i.cover_url} alt="" />
                : <span className="ti-cover"><IconBook width={20} height={20} /></span>}
              <div className="ti-body">
                <div className="ti-title">{i.title}</div>
                <div className="ti-meta">
                  {i.qty} × {rupiah(i.price)}{' '}
                  {i.is_preorder && <span className="badge b-po">{t('badge.preorder')}</span>}{' '}
                  {st === 'oos' && <span className="badge b-oos">{t('track.oosBadge')}</span>}
                  {st === 'cancelled' && <span className="badge b-oos">{t('track.cancelledBadge')}</span>}
                </div>
                {i.batch && <div className="ti-batch">{i.batch}</div>}
              </div>
              <div className="ti-price">{rupiah(i.price * i.qty)}</div>
            </div>
          );
        })}
      </div>

      <div className="track-sum">
        {m.oosAmount > 0 && (
          <>
            <div><span>{t('track.grossTotal')}</span><span>{rupiah(m.gross)}</span></div>
            <div className="red"><span>{t('track.oosDeducted')}</span><span>− {rupiah(m.oosAmount)}</span></div>
          </>
        )}
        <div><span>{t('track.shipping')}</span><span>{m.shipping > 0 ? rupiah(m.shipping) : t('track.shippingPending')}</span></div>
        <div className="big"><span>{t('track.orderTotal')}</span><span>{rupiah(m.total)}</span></div>
        <div><span>{t('track.paidSoFar')}</span><span>{rupiah(m.paid)}</span></div>
        {m.dueNow > 0 && m.plan === 'dp50' && <div className="big"><span>{t('track.dueNowDp')}</span><span>{rupiah(m.dueNow)}</span></div>}
        {m.balance > 0 && <div className="big"><span>{t('track.remaining')}</span><span>{rupiah(m.balance)}</span></div>}
        {m.refundDue > 0 && <div className="red"><span>{t('track.refundLabel')}</span><span>{rupiah(m.refundDue)}</span></div>}
        {m.oosAmount > 0 && <p className="muted hint" style={{ margin: '6px 0 0' }}>{t('track.oosInfo')}</p>}
      </div>

      <p style={{ display: 'flex', alignItems: 'flex-start', gap: 7, marginTop: 14 }}>
        <IconMapPin width={17} height={17} style={{ marginTop: 3, flex: 'none' }} />
        <span><b>{t('track.shipTo')}</b> {order.address}</span>
      </p>

      {!m.cancelled && m.balance > 0 && (
        <div style={{ marginTop: 12, paddingTop: 14, borderTop: '1px dashed var(--line-strong)' }}>
          <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '1rem' }}>
            <IconCreditCard width={18} height={18} /> {t('track.payFor', { code: order.code })}
          </h3>
          <p className="pay-info">{s.bank_info || t('track.paymentFallback')}</p>
          {s.qris_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={s.qris_url} alt="QRIS" style={{ maxWidth: 210, borderRadius: 12, marginTop: 10, border: '1px solid var(--line)' }} />
          )}
          <div className="field" style={{ marginTop: 14 }}>
            <label htmlFor={`proof-${order.code}`}>{t('track.upload')}</label>
            <input id={`proof-${order.code}`} type="file" accept="image/*" onChange={(e) => upload(e.target.files?.[0])} disabled={busy} />
          </div>
          {safeUrl(order.proof_url) && (
            <p className="muted" style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
              <IconCheck width={16} height={16} /> {t('track.proofReceived')}{' '}
              <a href={safeUrl(order.proof_url)} target="_blank" rel="noreferrer">{t('track.view')}</a>
            </p>
          )}
        </div>
      )}

      <div className="row" style={{ marginTop: 10 }}>
        <button type="button" className="btn btn-ghost btn-sm" onClick={orderAgain} disabled={busy}>
          <IconCart width={16} height={16} /> {busy ? t('common.loading') : t('track.orderAgain')}
        </button>
      </div>
    </div>
  );
}

function Lacak() {
  const sp = useSearchParams();
  const { history } = useCart();
  const s = useSettings();
  const { t, lang } = useI18n();
  const [code, setCode] = useState(sp.get('code') || '');
  const [phone, setPhone] = useState(sp.get('phone') || '');
  const [data, setData] = useState(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState('all');
  const [batch, setBatch] = useState('');
  const [query, setQuery] = useState('');
  const baru = sp.get('baru');
  const newOrder = sp.get('order');

  const cari = async (c = code, p = phone) => {
    setBusy(true);
    setMsg('');
    const { data: res, error } = await supabase.rpc('track_order', { p_code: c, p_phone: p });
    setBusy(false);
    if (error) { setMsg(error.message); return; }
    if (!res) { setData(null); setMsg(t('track.notFound')); return; }
    setData(res);
    if (res.customer_code && res.customer_code !== c) setCode(res.customer_code);
  };

  useEffect(() => {
    if (sp.get('code') && sp.get('phone')) cari(sp.get('code'), sp.get('phone'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const orders = useMemo(() => data?.orders || [], [data]);
  const batches = useMemo(() => {
    const set = new Set();
    let none = false;
    orders.forEach((o) => o.items.forEach((i) => (i.batch ? set.add(i.batch) : (none = true))));
    return { list: [...set].sort(), none };
  }, [orders]);

  // ringkasan semua pesanan (yang tidak dibatalkan)
  const sum = useMemo(() => {
    const acc = { items: 0, gone: 0, total: 0, paid: 0, balance: 0, refundPending: 0, refundDue: 0, dueNow: 0 };
    orders.forEach((o) => {
      const m = orderMoney(o, o.items);
      acc.paid += m.paid;
      acc.refundPending += m.refundPending;
      acc.refundDue += m.refundDue;
      if (m.cancelled) return;
      acc.items += m.activeQty;
      acc.gone += m.inactiveQty;
      acc.total += m.total;
      acc.balance += m.balance;
      acc.dueNow += m.dueNow;
    });
    return acc;
  }, [orders]);

  const q = query.trim().toLowerCase();
  const matchItem = (o, i) => {
    if (q && !String(i.title).toLowerCase().includes(q)) return false;
    if (batch === NO_BATCH && i.batch) return false;
    if (batch && batch !== NO_BATCH && i.batch !== batch) return false;
    if (tab === 'gone') return isInactive(i) || o.status === 'cancelled';
    if (tab === 'shipped') return o.status === 'shipped' && !isInactive(i);
    if (tab === 'progress') return o.status !== 'shipped' && o.status !== 'cancelled' && !isInactive(i);
    return true;
  };
  const shown = orders.map((o) => ({ o, items: o.items.filter((i) => matchItem(o, i)) })).filter((x) => x.items.length > 0);
  const firstName = data ? String(data.customer_name || '').split(' ')[0] : '';

  return (
    <div className="container">
      <div className="page-head">
        <span className="eyebrow"><IconSearch width={14} height={14} /> {t('track.eyebrow')}</span>
        <div className="row between" style={{ alignItems: 'flex-end', gap: 16 }}>
          <div>
            <h1 style={{ marginTop: 14 }}>{t('track.title')}</h1>
            <p>{t('track.subtitle')}</p>
          </div>
          <JoinGroup label={t('track.joinGroup')} />
        </div>
      </div>

      {baru && data && <div className="alert ok">{t('track.success', { code: data.customer_code })}</div>}

      <div className="card" style={{ marginBottom: 18 }}>
        <form className="track-search" onSubmit={(e) => { e.preventDefault(); cari(); }}>
          <div>
            <label htmlFor="code">{t('track.code')}</label>
            <input id="code" placeholder={t('track.codePlaceholder')} value={code} onChange={(e) => setCode(e.target.value)} />
          </div>
          <div>
            <label htmlFor="phone">{t('track.phone')}</label>
            <input id="phone" inputMode="tel" placeholder={t('track.phonePlaceholder')} value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            <IconSearch width={17} height={17} /> {busy ? t('track.searching') : t('track.search')}
          </button>
        </form>

        {history.length > 0 && (
          <div className="row" style={{ marginTop: 14 }}>
            <span className="muted" style={{ fontSize: '.8rem', fontWeight: 700 }}>{t('track.history')}</span>
            {history.map((h) => (
              <button key={h.code} type="button" className="chip" onClick={() => { setCode(h.code); setPhone(h.phone); cari(h.code, h.phone); }}>
                {h.code}
              </button>
            ))}
          </div>
        )}
      </div>

      {msg && <div className={`alert ${msg === t('track.proofSent') ? 'ok' : ''}`}>{msg}</div>}

      {data && (
        <div className="card order-card" style={{ marginTop: 18 }}>
          <div className="track-hero">
            <div className="code">{t('track.customerCode')}: {data.customer_code}</div>
            <h2>{t('track.hi', { name: firstName })}</h2>
            <small style={{ opacity: 0.8 }}>{t('track.customerCodeHint')} · {t('track.ordersCount', { count: orders.length })}</small>
          </div>

          <div className="track-stats">
            <div className="track-stat items">
              <span>{t('track.statItems')}</span>
              <b>{t('track.pcs', { count: sum.items })}</b>
              {sum.gone > 0 && <small>{t('track.oosCount', { count: sum.gone })}</small>}
            </div>
            <div className="track-stat">
              <span>{t('track.statTotal')}</span>
              <b>{rupiah(sum.total)}</b>
            </div>
            <div className="track-stat paid">
              <span>{t('track.statPaid')}</span>
              <b>{rupiah(sum.paid)}</b>
            </div>
            <div className={`track-stat balance ${sum.balance === 0 && sum.paid > 0 && sum.total > 0 ? 'zero' : ''}`}>
              <span>{t('track.statBalance')}</span>
              <b>{rupiah(sum.balance)}</b>
              {sum.balance === 0 && sum.paid > 0 && sum.total > 0 && <small>{t('track.lunas')}</small>}
              {sum.dueNow > 0 && <small>{t('track.dueNowDp')}: {rupiah(sum.dueNow)}</small>}
            </div>
          </div>

          {sum.refundDue > 0 && (
            <div className={`refund-note ${sum.refundPending > 0 ? '' : 'done'}`}>
              {sum.refundPending > 0 ? <IconCreditCard width={22} height={22} /> : <IconCheck width={22} height={22} />}
              <div>
                <b>{sum.refundPending > 0 ? t('track.refundPendingTitle', { amount: rupiah(sum.refundPending) }) : t('track.refundDoneTitle', { amount: rupiah(sum.refundDue) })}</b>
                {sum.refundPending > 0 ? t('track.refundPendingBody') : t('track.refundDoneBody')}
              </div>
            </div>
          )}

          <div className="track-filters">
            <div className="search-box">
              <IconSearch width={16} height={16} />
              <input placeholder={t('track.searchItem')} value={query} onChange={(e) => setQuery(e.target.value)} aria-label={t('track.searchItem')} />
            </div>
            <select value={batch} onChange={(e) => setBatch(e.target.value)} aria-label={t('track.allBatches')}>
              <option value="">{t('track.allBatches')}</option>
              {batches.list.map((b) => <option key={b} value={b}>{b}</option>)}
              {batches.none && <option value={NO_BATCH}>{t('track.noBatch')}</option>}
            </select>
          </div>
          <div className="item-tabs" role="tablist">
            {[['all', t('track.tabAll')], ['progress', t('track.tabActive')], ['shipped', t('track.tabShipped')], ['gone', t('track.tabGone')]].map(([k, label]) => (
              <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{label}</button>
            ))}
          </div>

          <div className="order-blocks">
            {shown.map(({ o, items }) => (
              <OrderCard
                key={o.code}
                order={o}
                items={items}
                phone={phone}
                s={s}
                t={t}
                lang={lang}
                isNew={o.code === newOrder}
                onReload={() => cari()}
                onMsg={setMsg}
              />
            ))}
            {shown.length === 0 && <p className="muted">{t('track.noMatch')}</p>}
          </div>

          {hasWa(s.wa_number) && (
            <a
              className="btn btn-sky btn-sm"
              target="_blank"
              rel="noreferrer"
              style={{ marginTop: 14 }}
              href={waLink(s.wa_number, `${t('wa.general')} ${data.customer_code} - ${data.customer_name}.`)}
            >
              <IconWhatsApp width={16} height={16} /> {t('track.contact')}
            </a>
          )}
        </div>
      )}
    </div>
  );
}

export default function Page() {
  return <Suspense fallback={<Loading style={{ padding: 60 }} />}><Lacak /></Suspense>;
}

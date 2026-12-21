'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useI18n } from '@/lib/i18n';
import { eventState, sortBatches, STATE_LABEL } from '@/lib/batch';
import Loading from '@/components/Loading';
import { IconTag, IconSearch } from '@/components/Icons';

export default function RiwayatPO() {
  const { t } = useI18n();
  const [list, setList] = useState(null);
  const [group, setGroup] = useState('');
  const [state, setState] = useState('');

  useEffect(() => {
    supabase.from('events').select('*').eq('is_active', true).eq('kind', 'PO').order('created_at', { ascending: false })
      .then(({ data }) => setList(sortBatches(data || [])));
  }, []);

  const groups = useMemo(() => [...new Set((list || []).map((e) => e.title))].sort(), [list]);
  const shown = (list || []).filter((e) => (!group || e.title === group) && (!state || eventState(e) === state));

  return (
    <div className="container">
      <div className="page-head">
        <span className="eyebrow"><IconTag width={14} height={14} /> {t('batch.eyebrow')}</span>
        <div className="row between" style={{ alignItems: 'flex-end', gap: 16 }}>
          <div>
            <h1 style={{ marginTop: 14 }}>{t('batch.title')}</h1>
            <p>{t('batch.subtitle')}</p>
          </div>
          <Link href="/pesanan" className="btn btn-sky btn-sm"><IconSearch width={16} height={16} /> {t('batch.track')}</Link>
        </div>
      </div>

      {list === null ? <Loading style={{ padding: 40 }} /> : (
        <div className="card" style={{ marginBottom: 48 }}>
          <div className="batch-filters">
            <div className="item-tabs" role="tablist" style={{ margin: 0 }}>
              {[['', t('track.tabAll')], ['open', STATE_LABEL.open], ['soon', STATE_LABEL.soon], ['closed', STATE_LABEL.closed]].map(([k, label]) => (
                <button key={k || 'all'} type="button" role="tab" aria-selected={state === k} className={state === k ? 'on' : ''} onClick={() => setState(k)}>{label}</button>
              ))}
            </div>
            {groups.length > 1 && (
              <select value={group} onChange={(e) => setGroup(e.target.value)} aria-label={t('batch.allPo')}>
                <option value="">{t('batch.allPo')}</option>
                {groups.map((g) => <option key={g} value={g}>{g}</option>)}
              </select>
            )}
          </div>

          <div className="batch-history">
            {shown.map((e) => {
              const st = eventState(e);
              return (
                <Link key={e.id} href={`/katalog?event=${e.id}`} className="batch-row">
                  <div>
                    <h3>{e.title}</h3>
                    {e.batch && <div className="batch-meta">{t('batch.label')}: <b>{e.batch}</b></div>}
                    {e.description && <p>{e.description}</p>}
                  </div>
                  <div className="batch-right">
                    <span className={`batch-status ${st}`}>{STATE_LABEL[st]}</span>
                    {(e.shipping_status || e.eta) && (
                      <>
                        <small>{t('batch.shippingEta')}</small>
                        <b>{e.shipping_status}{e.shipping_status && e.eta && <span className="dot">•</span>}{e.eta && `ETA ${e.eta}`}</b>
                      </>
                    )}
                  </div>
                </Link>
              );
            })}
            {shown.length === 0 && <p className="muted">{t('batch.empty')}</p>}
          </div>
        </div>
      )}
    </div>
  );
}

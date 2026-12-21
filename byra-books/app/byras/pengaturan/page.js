'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useReloadSettings } from '@/lib/useSettings';
import { dbError, waLink } from '@/lib/format';
import { SingleImage } from '@/components/admin/ImageUpload';
import { Panel, Field } from '@/components/admin/Editors';
import { IconBook, IconCreditCard, IconCheck, IconWhatsApp, IconLayout } from '@/components/Icons';

const KEYS = [
  'store_name', 'wa_number', 'wa_message_id', 'wa_message_en',
  'announcement_id', 'announcement_en', 'bank_info', 'qris_url',
];

export default function Pengaturan() {
  const reload = useReloadSettings();
  const [v, setV] = useState({});
  const [saved, setSaved] = useState('');
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase.from('settings').select('*').then(({ data }) => {
      const o = {};
      (data || []).forEach((r) => (o[r.key] = r.value || ''));
      setV(o);
      setSaved(JSON.stringify(KEYS.map((k) => o[k] || '')));
    });
  }, []);

  const set = (k, val) => setV((p) => ({ ...p, [k]: val }));
  const dirty = JSON.stringify(KEYS.map((k) => v[k] || '')) !== saved;

  const save = async () => {
    setBusy(true);
    const rows = KEYS.map((key) => ({ key, value: String(v[key] || '').trim() }));
    const { error } = await supabase.from('settings').upsert(rows);
    setBusy(false);
    if (error) { setMsg({ type: 'err', text: dbError(error.message) }); return; }
    setSaved(JSON.stringify(KEYS.map((k) => v[k] || '')));
    await reload();
    setMsg({ type: 'ok', text: 'Pengaturan tersimpan ✔' });
  };

  const waDigits = String(v.wa_number || '').replace(/\D/g, '');
  const waOk = /^62\d{8,13}$/.test(waDigits) || /^0\d{8,13}$/.test(waDigits);
  const input = (k, placeholder) => <input value={v[k] || ''} placeholder={placeholder} onChange={(e) => set(k, e.target.value)} />;

  return (
    <>
      <div className="row between" style={{ marginBottom: 4 }}>
        <div>
          <h1>Pengaturan Toko</h1>
          <p className="muted" style={{ margin: 0 }}>
            Nama toko, nomor WhatsApp admin, pengumuman, dan info pembayaran. Untuk warna, banner, menu, dan footer buka{' '}
            <Link href="/byras/tampilan">Tampilan Website</Link>.
          </p>
        </div>
        <button className="btn" onClick={save} disabled={busy || !dirty}>
          {busy ? 'Menyimpan…' : <><IconCheck width={17} height={17} /> {dirty ? 'Simpan' : 'Tersimpan'}</>}
        </button>
      </div>

      {msg && <div className={`alert ${msg.type === 'ok' ? 'ok' : ''}`}>{msg.text}</div>}

      <div className="grid grid-2" style={{ alignItems: 'start', marginTop: 16 }}>
        <div>
          <Panel icon={IconWhatsApp} title="WhatsApp admin" desc="Nomor ini dipakai tombol “Chat admin”, footer, dan konfirmasi pesanan.">
            <Field label="Nomor WhatsApp admin" hint="Boleh ditulis 08xx atau 628xx. Contoh: 081234567890">
              {input('wa_number', '6281234567890')}
            </Field>
            {v.wa_number && !waOk && <div className="alert" style={{ marginTop: -6 }}>Nomor sepertinya belum benar. Gunakan format 08xx atau 628xx.</div>}
            <Field label="Pesan pembuka otomatis (Indonesia)" hint="Teks yang langsung terisi saat pembeli menekan tombol chat. Kosongkan untuk pesan bawaan.">
              <textarea rows={2} value={v.wa_message_id || ''} placeholder="Halo kak, saya mau tanya soal buku." onChange={(e) => set('wa_message_id', e.target.value)} />
            </Field>
            <Field label="Pesan pembuka otomatis (English)">
              <textarea rows={2} value={v.wa_message_en || ''} placeholder="Hello, I would like to ask about a book." onChange={(e) => set('wa_message_en', e.target.value)} />
            </Field>
            {v.wa_number && (
              <a className="btn btn-ghost btn-sm" href={waLink(v.wa_number, v.wa_message_id || 'Tes chat admin')} target="_blank" rel="noreferrer">
                <IconWhatsApp width={15} height={15} /> Coba buka chat
              </a>
            )}
          </Panel>

          <Panel icon={IconBook} title="Informasi toko">
            <Field label="Nama toko" hint="Tampil di judul, footer, dan pesan.">{input('store_name', 'Byra Books')}</Field>
            <Field label="Pengumuman di atas beranda (Indonesia)" hint="Kosongkan kalau tidak ingin ada pengumuman.">{input('announcement_id')}</Field>
            <Field label="Announcement (English)">{input('announcement_en')}</Field>
          </Panel>
        </div>

        <div>
          <Panel icon={IconCreditCard} title="Pembayaran" desc="Ditampilkan ke pembeli setelah checkout dan di halaman lacak pesanan.">
            <Field label="Info transfer" hint="Contoh: BCA 1234567890 a.n. Nama Toko">
              <textarea rows={4} value={v.bank_info || ''} onChange={(e) => set('bank_info', e.target.value)} />
            </Field>
            <Field label="Gambar QRIS">
              <SingleImage value={v.qris_url} onChange={(url) => set('qris_url', url)} prefix="qris" maxSize={1000} keepPng hint="Upload foto/screenshot QRIS toko." />
            </Field>
          </Panel>

          <Panel icon={IconLayout} title="Ingin mengubah tampilan?" desc="Banner, warna, logo, menu, sosial media, dan footer ada di menu Tampilan Website.">
            <Link href="/byras/tampilan" className="btn btn-ghost btn-sm">Buka Tampilan Website →</Link>
          </Panel>
        </div>
      </div>
    </>
  );
}

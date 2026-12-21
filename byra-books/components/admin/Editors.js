'use client';
import { useState } from 'react';
import { IconChevronUp, IconChevronDown, IconPlus, IconTrash } from '@/components/Icons';

export function moveIn(list, i, d) {
  const next = [...list];
  const j = i + d;
  if (j < 0 || j >= next.length) return list;
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

/** Kartu bagian dengan judul + penjelasan singkat (bahasa sederhana untuk admin). */
export function Panel({ title, desc, icon: Icon, actions, children }) {
  return (
    <div className="card panel">
      <div className="panel-head">
        <div className="row" style={{ gap: 10, alignItems: 'flex-start', flexWrap: 'nowrap' }}>
          {Icon && <span className="stat-icon panel-icon"><Icon width={17} height={17} /></span>}
          <div>
            <h2>{title}</h2>
            {desc && <p className="muted panel-desc">{desc}</p>}
          </div>
        </div>
        {actions}
      </div>
      {children}
    </div>
  );
}

export function Field({ label, hint, children }) {
  return (
    <div className="field">
      {label && <label>{label}</label>}
      {children}
      {hint && <div className="muted hint">{hint}</div>}
    </div>
  );
}

export function Toggle({ checked, onChange, label, hint }) {
  return (
    <label className="toggle-row">
      <span className={`switch ${checked ? 'on' : ''}`}>
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        <span />
      </span>
      <span>
        <b>{label}</b>
        {hint && <span className="muted hint" style={{ display: 'block', marginTop: 0 }}>{hint}</span>}
      </span>
    </label>
  );
}

export const LINK_PRESETS = [
  ['/', 'Beranda'],
  ['/katalog', 'Katalog (semua buku)'],
  ['/katalog?status=ready', 'Katalog: Ready stock'],
  ['/katalog?status=preorder', 'Katalog: Pre-order'],
  ['/katalog?sort=terlaris', 'Katalog: Terlaris'],
  ['/katalog?origin=impor', 'Katalog: Buku impor'],
  ['/pesanan', 'Lacak pesanan'],
  ['/batch', 'Riwayat PO (semua batch)'],
  ['/tentang', 'Halaman Tentang'],
  ['/tentang#order', 'Cara order (di halaman Tentang)'],
  ['/kalkulator', 'Kalkulator fee'],
  ['/wishlist', 'Wishlist'],
  ['wa', 'Chat WhatsApp admin'],
  ['group', 'Grup order (link di tab Katalog & Fitur)'],
];

/** Pilih tujuan link dari daftar, atau isi link sendiri. */
export function LinkField({ value, onChange, label = 'Tujuan saat diklik' }) {
  const known = LINK_PRESETS.some(([v]) => v === value);
  const [custom, setCustom] = useState(!known && !!value);
  const isCustom = custom || (!known && !!value);
  return (
    <Field label={label} hint={isCustom ? 'Contoh: https://instagram.com/tokoku atau /katalog?category=Novel' : undefined}>
      <select
        value={isCustom ? '__custom' : value || ''}
        onChange={(e) => {
          if (e.target.value === '__custom') { setCustom(true); onChange(''); } else { setCustom(false); onChange(e.target.value); }
        }}
      >
        {!value && !isCustom && <option value="">— pilih —</option>}
        {LINK_PRESETS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        <option value="__custom">Link lain (ketik sendiri)…</option>
      </select>
      {isCustom && (
        <input style={{ marginTop: 8 }} value={value || ''} onChange={(e) => onChange(e.target.value)} placeholder="https://… atau /halaman" />
      )}
    </Field>
  );
}

/**
 * Daftar item yang bisa diurutkan, disembunyikan, dihapus, ditambah.
 * renderFields(item, set) → isi form per item; title(item) → judul baris.
 */
export function ListEditor({ items, onChange, renderFields, title, onAdd, addLabel = 'Tambah', canDelete = true, collapsed = false }) {
  const [openId, setOpenId] = useState(collapsed ? null : '__all');
  const set = (i, patch) => onChange(items.map((it, x) => (x === i ? { ...it, ...patch } : it)));
  return (
    <div className="editor-list">
      {items.map((it, i) => {
        const open = openId === '__all' || openId === it.id;
        return (
          <div className={`editor-row ${it.visible === false ? 'is-hidden' : ''}`} key={it.id}>
            <div className="editor-head">
              <label className="check" style={{ margin: 0 }} title="Centang = tampil di website">
                <input type="checkbox" checked={it.visible !== false} onChange={(e) => set(i, { visible: e.target.checked })} />
                <b>{title(it, i)}</b>
                {it.visible === false && <span className="badge" style={{ background: 'var(--muted)' }}>disembunyikan</span>}
              </label>
              <div className="row" style={{ gap: 4 }}>
                {collapsed && (
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpenId(open ? null : it.id)}>
                    {open ? 'Tutup' : 'Ubah'}
                  </button>
                )}
                <button type="button" className="icon-btn sm" onClick={() => onChange(moveIn(items, i, -1))} disabled={i === 0} aria-label="Naikkan" title="Naikkan">
                  <IconChevronUp width={15} height={15} />
                </button>
                <button type="button" className="icon-btn sm" onClick={() => onChange(moveIn(items, i, 1))} disabled={i === items.length - 1} aria-label="Turunkan" title="Turunkan">
                  <IconChevronDown width={15} height={15} />
                </button>
                {canDelete && (
                  <button
                    type="button"
                    className="icon-btn sm danger"
                    onClick={() => {
                      const name = title(it, i);
                      if (confirm(typeof name === 'string' ? `Hapus "${name}"?` : 'Hapus item ini?')) onChange(items.filter((_, x) => x !== i));
                    }}
                    aria-label="Hapus"
                    title="Hapus"
                  >
                    <IconTrash width={15} height={15} />
                  </button>
                )}
              </div>
            </div>
            {open && renderFields && <div className="editor-body">{renderFields(it, (patch) => set(i, patch), i)}</div>}
          </div>
        );
      })}
      {onAdd && (
        <button type="button" className="btn btn-ghost btn-sm" style={{ alignSelf: 'flex-start' }} onClick={() => { const n = onAdd(); onChange([...items, n]); if (collapsed) setOpenId(n.id); }}>
          <IconPlus width={16} height={16} /> {addLabel}
        </button>
      )}
    </div>
  );
}

/** Dua kolom input teks: Indonesia & English. */
export function BiText({ item, set, base, label, area = false, placeholder }) {
  const Input = area ? 'textarea' : 'input';
  return (
    <div className="grid grid-2 bi-text">
      <Field label={`${label} (Indonesia)`}>
        <Input rows={area ? 3 : undefined} value={item[`${base}_id`] || ''} placeholder={placeholder} onChange={(e) => set({ [`${base}_id`]: e.target.value })} />
      </Field>
      <Field label={`${label} (English)`}>
        <Input rows={area ? 3 : undefined} value={item[`${base}_en`] || ''} onChange={(e) => set({ [`${base}_en`]: e.target.value })} />
      </Field>
    </div>
  );
}

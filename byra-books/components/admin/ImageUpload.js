'use client';
import { useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { dbError } from '@/lib/format';
import { IconImage, IconTrash, IconUpload } from '@/components/Icons';

/** Perkecil gambar di browser sebelum upload (hemat kuota & lebih cepat dibuka). */
async function shrink(file, { maxSize = 1000, keepPng = false } = {}) {
  if (!file.type.startsWith('image/') || file.type === 'image/gif' || file.type === 'image/svg+xml') return file;
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = url;
    });
    const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    const png = keepPng || file.type === 'image/png';
    const type = png ? 'image/png' : 'image/jpeg';
    const blob = await new Promise((r) => canvas.toBlob(r, type, 0.85));
    if (!blob || blob.size >= file.size) return file;
    const name = file.name.replace(/\.[^.]+$/, '') + (png ? '.png' : '.jpg');
    return new File([blob], name, { type });
  } catch {
    return file;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function uploadImage(file, { prefix = 'img', maxSize, keepPng } = {}) {
  const small = await shrink(file, { maxSize, keepPng });
  const path = `${prefix}-${Date.now()}-${small.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
  const { error } = await supabase.storage.from('covers').upload(path, small);
  if (error) throw new Error(dbError(error.message));
  return supabase.storage.from('covers').getPublicUrl(path).data.publicUrl;
}

/**
 * Satu gambar (logo, QRIS, dll).
 * value: url, onChange(url)
 */
export function SingleImage({ value, onChange, prefix = 'img', keepPng = false, maxSize = 800, hint, dark = false }) {
  const input = useRef(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const pick = async (file) => {
    if (!file) return;
    setBusy(true); setErr('');
    try { onChange(await uploadImage(file, { prefix, keepPng, maxSize })); } catch (e) { setErr(e.message); }
    setBusy(false);
    if (input.current) input.current.value = '';
  };
  return (
    <div className="img-single">
      <div className={`img-thumb ${dark ? 'dark' : ''}`}>
        {value
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={value} alt="" />
          : <span className="muted"><IconImage width={22} height={22} /></span>}
      </div>
      <div>
        <div className="row" style={{ gap: 8 }}>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => input.current?.click()} disabled={busy}>
            <IconUpload width={15} height={15} /> {busy ? 'Mengupload…' : value ? 'Ganti gambar' : 'Upload gambar'}
          </button>
          {value && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => onChange('')} disabled={busy}>
              <IconTrash width={15} height={15} /> Hapus
            </button>
          )}
        </div>
        {hint && <div className="muted hint">{hint}</div>}
        {err && <div className="alert" style={{ margin: '8px 0 0' }}>{err}</div>}
      </div>
      <input ref={input} type="file" accept="image/*" hidden onChange={(e) => pick(e.target.files?.[0])} />
    </div>
  );
}

/**
 * Beberapa gambar (maks `max`), misalnya cover untuk banner.
 * value: [url], onChange([url])
 */
export function MultiImage({ value = [], onChange, max = 4, prefix = 'banner' }) {
  const input = useRef(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const add = async (files) => {
    const list = Array.from(files || []).slice(0, max - value.length);
    if (!list.length) return;
    setBusy(true); setErr('');
    const urls = [];
    for (const f of list) {
      try { urls.push(await uploadImage(f, { prefix, maxSize: 900 })); } catch (e) { setErr(e.message); }
    }
    onChange([...value, ...urls].slice(0, max));
    setBusy(false);
    if (input.current) input.current.value = '';
  };
  const move = (i, d) => {
    const next = [...value];
    const j = i + d;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  return (
    <div>
      <div className="img-multi">
        {value.map((src, i) => (
          <div className="img-tile" key={`${i}-${src.slice(-30)}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt="" />
            <div className="img-tile-actions">
              <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Geser kiri">‹</button>
              <button type="button" onClick={() => onChange(value.filter((_, x) => x !== i))} aria-label="Hapus"><IconTrash width={13} height={13} /></button>
              <button type="button" onClick={() => move(i, 1)} disabled={i === value.length - 1} aria-label="Geser kanan">›</button>
            </div>
          </div>
        ))}
        {value.length < max && (
          <button type="button" className="img-add" onClick={() => input.current?.click()} disabled={busy}>
            <IconUpload width={20} height={20} />
            <span>{busy ? 'Mengupload…' : 'Tambah gambar'}</span>
          </button>
        )}
      </div>
      <div className="muted hint">Maksimal {max} gambar. Bisa pilih beberapa sekaligus. Ukuran otomatis diperkecil.</div>
      {err && <div className="alert" style={{ margin: '8px 0 0' }}>{err}</div>}
      <input ref={input} type="file" accept="image/*" multiple hidden onChange={(e) => add(e.target.files)} />
    </div>
  );
}

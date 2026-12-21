'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useSettings, useReloadSettings } from '@/lib/useSettings';
import { dbError } from '@/lib/format';
import { parseHomeLayout, serializeHomeLayout, TEXT_SECTIONS } from '@/lib/homeLayout';
import { parseAboutSections, serializeAboutSections, newAboutSection } from '@/lib/aboutDefaults';
import {
  parseSlides, newSlide, SLIDE_SOURCES, parseShortcuts, newShortcut, SHORTCUT_ICONS,
  parseNav, newNavItem, parseFooterLinks, parseTheme, THEME_PRESETS, FONT_OPTIONS,
  FOOTER_TEXT_DEFAULTS, isOn, serialize, DEFAULT_THEME,
} from '@/lib/siteConfig';
import { SHORTCUT_ICON_MAP } from '@/components/shortcutIcons';
import { MultiImage, SingleImage } from '@/components/admin/ImageUpload';
import { Panel, Field, Toggle, LinkField, ListEditor, BiText } from '@/components/admin/Editors';
import {
  IconCheck, IconImage, IconLayout, IconPalette, IconMenu, IconGrid, IconBook, IconEye, IconX, IconRefresh,
} from '@/components/Icons';

const TABS = [
  { id: 'banner', label: 'Banner', icon: IconImage, desc: 'Slide besar paling atas di beranda' },
  { id: 'home', label: 'Susunan Beranda', icon: IconLayout, desc: 'Urutan bagian & tombol bulat' },
  { id: 'theme', label: 'Warna, Font & Logo', icon: IconPalette, desc: 'Gaya keseluruhan website' },
  { id: 'menu', label: 'Menu, Kontak & Footer', icon: IconMenu, desc: 'Menu atas, sosmed, bagian bawah' },
  { id: 'catalog', label: 'Katalog & Fitur', icon: IconGrid, desc: 'Tampilan katalog, kalkulator, grup' },
  { id: 'about', label: 'Halaman Tentang', icon: IconBook, desc: 'Isi halaman Tentang & cara order' },
];

// key teks sederhana yang disimpan apa adanya
const TEXT_KEYS = [
  'logo_url', 'logo_footer_url', 'footer_style', 'footer_about_id', 'footer_about_en', 'footer_hours',
  'footer_address', 'footer_copyright', 'instagram_url', 'tiktok_url', 'shopee_url', 'wa_float_label',
  'show_wa_float', 'show_lang_toggle', 'catalog_default_view', 'catalog_show_filters', 'catalog_show_covers',
  'show_calculator', 'join_group_url',
];

function fromSettings(s) {
  const text = {};
  TEXT_KEYS.forEach((k) => { text[k] = s[k] ?? ''; });
  ['footer_about_id', 'footer_about_en', 'footer_hours'].forEach((k) => { if (s[k] == null) text[k] = FOOTER_TEXT_DEFAULTS[k]; });
  return {
    layout: parseHomeLayout(s.home_layout),
    slides: parseSlides(s.hero_slides),
    shortcuts: parseShortcuts(s.shortcuts),
    nav: parseNav(s.nav_menu),
    footerLinks: parseFooterLinks(s.footer_links),
    theme: parseTheme(s.theme),
    about: parseAboutSections(s.about_sections),
    text,
  };
}

function toRows(st) {
  return [
    { key: 'home_layout', value: serializeHomeLayout(st.layout) },
    { key: 'hero_slides', value: serialize(st.slides) },
    { key: 'shortcuts', value: serialize(st.shortcuts) },
    { key: 'nav_menu', value: serialize(st.nav) },
    { key: 'footer_links', value: serialize(st.footerLinks) },
    { key: 'theme', value: serialize(st.theme) },
    { key: 'about_sections', value: serializeAboutSections(st.about) },
    ...TEXT_KEYS.map((k) => ({ key: k, value: String(st.text[k] ?? '').trim() })),
  ];
}

export default function Tampilan() {
  const s = useSettings();
  const reload = useReloadSettings();
  const [tab, setTab] = useState('banner');
  const [st, setSt] = useState(null);
  const [savedJson, setSavedJson] = useState('');
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(false);
  const [previewKey, setPreviewKey] = useState(0);
  const [previewMobile, setPreviewMobile] = useState(false);
  const initialized = useRef(false);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get('tab');
    if (q && TABS.some((x) => x.id === q)) setTab(q);
  }, []);

  useEffect(() => {
    if (initialized.current || Object.keys(s).length === 0) return;
    initialized.current = true;
    const init = fromSettings(s);
    setSt(init);
    setSavedJson(JSON.stringify(toRows(init)));
  }, [s]);

  const dirty = useMemo(() => st && JSON.stringify(toRows(st)) !== savedJson, [st, savedJson]);

  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  if (!st) return <p className="muted">Memuat pengaturan tampilan…</p>;

  const up = (key, value) => setSt((p) => ({ ...p, [key]: typeof value === 'function' ? value(p[key]) : value }));
  const setText = (k, v) => setSt((p) => ({ ...p, text: { ...p.text, [k]: v } }));
  const setTheme = (patch) => setSt((p) => ({ ...p, theme: { ...p.theme, ...patch } }));
  const t = st.text;

  const save = async () => {
    setBusy(true);
    setMsg(null);
    const rows = toRows(st);
    const { error } = await supabase.from('settings').upsert(rows);
    setBusy(false);
    if (error) { setMsg({ type: 'err', text: dbError(error.message) }); return; }
    setSavedJson(JSON.stringify(rows));
    await reload();
    setPreviewKey((k) => k + 1);
    setMsg({ type: 'ok', text: 'Tersimpan ✔ Perubahan sudah tampil di website.' });
    setTimeout(() => setMsg((m) => (m?.type === 'ok' ? null : m)), 4000);
  };

  const discard = () => {
    if (!confirm('Batalkan semua perubahan yang belum disimpan?')) return;
    const init = fromSettings(s);
    setSt(init);
  };

  const current = TABS.find((x) => x.id === tab);

  return (
    <div className={`tampilan ${preview ? 'with-preview' : ''}`}>
      <div className="tampilan-main">
        <div className="row between" style={{ marginBottom: 4 }}>
          <div>
            <h1>Tampilan Website</h1>
            <p className="muted" style={{ margin: 0 }}>
              Ubah isi, susunan, dan warna website toko tanpa perlu programmer. Pilih menu di bawah, ubah, lalu klik <b>Simpan</b>.
            </p>
          </div>
          <div className="row">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPreview((v) => !v)}>
              <IconEye width={16} height={16} /> {preview ? 'Tutup pratinjau' : 'Pratinjau'}
            </button>
            <Link href="/" target="_blank" className="btn btn-ghost btn-sm">Buka website</Link>
          </div>
        </div>

        <div className="tab-cards" role="tablist">
          {TABS.map(({ id, label, icon: Icon, desc }) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} className={`tab-card ${tab === id ? 'on' : ''}`} onClick={() => setTab(id)}>
              <Icon width={18} height={18} />
              <span><b>{label}</b><small>{desc}</small></span>
            </button>
          ))}
        </div>

        {msg && <div className={`alert ${msg.type === 'ok' ? 'ok' : ''}`}>{msg.text}</div>}

        <div className="tab-body" aria-label={current.label}>
          {tab === 'banner' && <BannerTab slides={st.slides} onChange={(v) => up('slides', v)} />}
          {tab === 'home' && (
            <HomeTab layout={st.layout} setLayout={(v) => up('layout', v)} shortcuts={st.shortcuts} setShortcuts={(v) => up('shortcuts', v)} goBanner={() => setTab('banner')} />
          )}
          {tab === 'theme' && <ThemeTab theme={st.theme} setTheme={setTheme} text={t} setText={setText} />}
          {tab === 'menu' && (
            <MenuTab nav={st.nav} setNav={(v) => up('nav', v)} footerLinks={st.footerLinks} setFooterLinks={(v) => up('footerLinks', v)} text={t} setText={setText} />
          )}
          {tab === 'catalog' && <CatalogTab text={t} setText={setText} />}
          {tab === 'about' && <AboutTab about={st.about} setAbout={(v) => up('about', v)} />}
        </div>
      </div>

      {preview && (
        <aside className="preview-pane">
          <div className="preview-bar">
            <b>Pratinjau</b>
            <div className="row" style={{ gap: 6 }}>
              <button type="button" className={`btn btn-sm ${previewMobile ? 'btn-ghost' : ''}`} onClick={() => setPreviewMobile(false)}>Laptop</button>
              <button type="button" className={`btn btn-sm ${previewMobile ? '' : 'btn-ghost'}`} onClick={() => setPreviewMobile(true)}>HP</button>
              <button type="button" className="icon-btn sm" onClick={() => setPreviewKey((k) => k + 1)} title="Muat ulang"><IconRefresh width={15} height={15} /></button>
              <button type="button" className="icon-btn sm" onClick={() => setPreview(false)} title="Tutup"><IconX width={15} height={15} /></button>
            </div>
          </div>
          <div className={`preview-frame ${previewMobile ? 'mobile' : ''}`}>
            <iframe key={previewKey} src="/" title="Pratinjau website" />
          </div>
          <p className="muted hint" style={{ textAlign: 'center' }}>
            {dirty ? 'Pratinjau menampilkan versi tersimpan. Klik Simpan untuk melihat perubahan terbaru.' : 'Pratinjau sesuai versi tersimpan.'}
          </p>
        </aside>
      )}

      <div className={`save-bar ${dirty ? 'show' : ''}`}>
        <span><b>Ada perubahan yang belum disimpan.</b> <span className="muted">Website belum berubah sebelum kamu klik Simpan.</span></span>
        <div className="row" style={{ gap: 8 }}>
          <button type="button" className="btn btn-ghost btn-sm" onClick={discard} disabled={busy}>Batalkan</button>
          <button type="button" className="btn" onClick={save} disabled={busy}>
            {busy ? 'Menyimpan…' : <><IconCheck width={17} height={17} /> Simpan perubahan</>}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Tab: Banner ────────────────────────────────────────────────────────────
function BannerTab({ slides, onChange }) {
  return (
    <Panel
      icon={IconImage}
      title="Banner (slide atas beranda)"
      desc="Slide berganti otomatis tiap 6 detik. Gambar bisa diambil otomatis dari cover buku terlaris/pre-order, atau upload sendiri (misalnya foto cover buku best seller)."
    >
      <ListEditor
        items={slides}
        onChange={onChange}
        onAdd={newSlide}
        addLabel="Tambah slide"
        collapsed
        title={(sl, i) => `Slide ${i + 1}: ${sl.title_id || '(tanpa judul)'}`}
        renderFields={(sl, set) => (
          <>
            <BiText item={sl} set={set} base="title" label="Judul besar" />
            <BiText item={sl} set={set} base="subtitle" label="Kalimat kecil" />
            <BiText item={sl} set={set} base="button" label="Tulisan tombol" />
            <LinkField value={sl.link} onChange={(v) => set({ link: v })} label="Tombol mengarah ke" />
            <Field label="Gambar di samping judul">
              <div className="source-pick">
                {SLIDE_SOURCES.map((src) => (
                  <label key={src.id} className={`source-opt ${sl.source === src.id ? 'on' : ''}`}>
                    <input type="radio" name={`src-${sl.id}`} checked={sl.source === src.id} onChange={() => set({ source: src.id })} />
                    {src.label}
                  </label>
                ))}
              </div>
            </Field>
            {sl.source === 'upload' ? (
              <MultiImage value={sl.images} onChange={(v) => set({ images: v })} max={4} />
            ) : (
              <p className="muted hint">
                Cover diambil otomatis dari data buku (maksimal 4). Pastikan buku sudah punya foto cover di menu <b>Buku</b>.
              </p>
            )}
          </>
        )}
      />
    </Panel>
  );
}

// ── Tab: Susunan beranda ───────────────────────────────────────────────────
function HomeTab({ layout, setLayout, shortcuts, setShortcuts, goBanner }) {
  return (
    <>
      <Panel
        icon={IconLayout}
        title="Urutan bagian beranda"
        desc="Geser naik/turun untuk mengubah urutan. Hilangkan centang untuk menyembunyikan bagian. Judul boleh dikosongkan."
      >
        <ListEditor
          items={layout}
          onChange={setLayout}
          canDelete={false}
          collapsed
          title={(sec) => sec.label}
          renderFields={(sec, set) => (
            <>
              {sec.desc && <p className="muted hint" style={{ marginTop: 0 }}>{sec.desc}</p>}
              {sec.id === 'hero' && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={goBanner}>Atur isi banner →</button>
              )}
              {TEXT_SECTIONS.has(sec.id) && (
                <>
                  <BiText item={sec} set={set} base="title" label="Judul" />
                  <BiText item={sec} set={set} base="subtitle" label="Keterangan" />
                </>
              )}
            </>
          )}
        />
      </Panel>

      <Panel
        icon={IconGrid}
        title="Tombol pintasan bulat"
        desc="Tombol besar berbentuk lingkaran di beranda, untuk membantu pembeli menemukan hal penting dengan cepat."
      >
        <ListEditor
          items={shortcuts}
          onChange={setShortcuts}
          onAdd={newShortcut}
          addLabel="Tambah tombol"
          collapsed
          title={(sc) => {
            const Icon = SHORTCUT_ICON_MAP[sc.icon];
            return <span className="row" style={{ gap: 8, display: 'inline-flex' }}>{Icon && <Icon width={16} height={16} />}{sc.label_id || 'Tombol'}</span>;
          }}
          renderFields={(sc, set) => (
            <>
              <BiText item={sc} set={set} base="label" label="Tulisan" />
              <div className="grid grid-2">
                <Field label="Ikon">
                  <div className="icon-pick">
                    {SHORTCUT_ICONS.map(({ id, label }) => {
                      const Icon = SHORTCUT_ICON_MAP[id];
                      return (
                        <button key={id} type="button" title={label} className={sc.icon === id ? 'on' : ''} onClick={() => set({ icon: id })}>
                          <Icon width={20} height={20} />
                        </button>
                      );
                    })}
                  </div>
                </Field>
                <LinkField value={sc.link} onChange={(v) => set({ link: v })} />
              </div>
            </>
          )}
        />
      </Panel>
    </>
  );
}

// ── Tab: Warna, font & logo ────────────────────────────────────────────────
function ThemeTab({ theme, setTheme, text, setText }) {
  const colorField = (k, label, hint) => (
    <Field label={label} hint={hint}>
      <div className="color-input">
        <input type="color" value={theme[k]} onChange={(e) => setTheme({ [k]: e.target.value })} />
        <input value={theme[k]} onChange={(e) => setTheme({ [k]: e.target.value })} maxLength={7} />
      </div>
    </Field>
  );
  const font = FONT_OPTIONS.find((f) => f.id === theme.font_head) || FONT_OPTIONS[0];
  return (
    <>
      <Panel icon={IconPalette} title="Pilih gaya siap pakai" desc="Klik salah satu untuk langsung mengganti warna & font. Setelah itu masih bisa diubah sendiri di bawah.">
        <div className="preset-grid">
          {THEME_PRESETS.map((p) => {
            const on = p.primary === theme.primary && p.accent === theme.accent && p.background === theme.background;
            return (
              <button key={p.name} type="button" className={`preset ${on ? 'on' : ''}`} onClick={() => setTheme({ ...p, name: undefined })} style={{ background: p.background }}>
                <span className="preset-swatch">
                  <i style={{ background: p.primary }} /><i style={{ background: p.accent }} /><i style={{ background: p.background, border: '1px solid #0002' }} />
                </span>
                <span style={{ color: p.primary, fontFamily: (FONT_OPTIONS.find((f) => f.id === p.font_head) || FONT_OPTIONS[0]).css }}>{p.name}</span>
              </button>
            );
          })}
        </div>
      </Panel>

      <div className="grid grid-2" style={{ alignItems: 'start' }}>
        <Panel title="Warna & font" desc="Warna dipakai di tombol, judul, menu, dan footer.">
          {colorField('primary', 'Warna utama', 'Untuk judul, tombol, menu, footer.')}
          {colorField('accent', 'Warna aksen', 'Untuk sorotan kecil, garis, dan tombol kedua.')}
          {colorField('background', 'Warna latar', 'Warna dasar halaman. Pilih yang terang agar tulisan mudah dibaca.')}
          <Field label="Font judul">
            <select value={theme.font_head} onChange={(e) => setTheme({ font_head: e.target.value })}>
              {FONT_OPTIONS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
            </select>
          </Field>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setTheme(DEFAULT_THEME)}>Kembalikan ke warna awal</button>
        </Panel>

        <Panel title="Contoh tampilan" desc="Gambaran kasar hasil warna pilihanmu.">
          <div className="theme-sample" style={{ background: theme.background }}>
            <div className="ts-head" style={{ borderColor: `${theme.primary}22` }}>
              <span style={{ color: theme.primary, fontFamily: font.css, fontWeight: 700 }}>Nama Toko</span>
              <span className="ts-nav" style={{ color: theme.primary }}>KATALOG · PRE-ORDER · LACAK</span>
            </div>
            <div className="ts-body">
              <div style={{ color: theme.primary, fontFamily: font.css, fontSize: '2rem', fontWeight: 700, textShadow: `2px 2px 0 ${theme.accent}` }}>Best Seller</div>
              <p style={{ color: theme.primary, opacity: 0.75, margin: '6px 0 14px' }}>Buku favorit pembaca kami.</p>
              <span className="ts-btn" style={{ background: theme.primary }}>Lihat buku</span>
              <span className="ts-btn" style={{ background: theme.accent, color: theme.primary }}>Chat admin</span>
            </div>
            <div className="ts-foot" style={{ background: theme.primary }}>Footer</div>
          </div>
        </Panel>
      </div>

      <Panel icon={IconImage} title="Logo" desc="Disarankan file PNG dengan latar transparan. Kosongkan untuk memakai logo bawaan Byra Books.">
        <div className="grid grid-2">
          <Field label="Logo utama (di menu atas)">
            <SingleImage value={text.logo_url} onChange={(v) => setText('logo_url', v)} prefix="logo" keepPng maxSize={600} hint="Tampil di latar terang." />
          </Field>
          <Field label="Logo versi terang (untuk footer gelap)">
            <SingleImage value={text.logo_footer_url} onChange={(v) => setText('logo_footer_url', v)} prefix="logo-light" keepPng maxSize={600} dark hint="Biasanya logo berwarna putih." />
          </Field>
        </div>
      </Panel>
    </>
  );
}

// ── Tab: Menu, kontak & footer ─────────────────────────────────────────────
function MenuTab({ nav, setNav, footerLinks, setFooterLinks, text, setText }) {
  const linkRow = (it, set) => (
    <>
      <BiText item={it} set={set} base="label" label="Tulisan" />
      <LinkField value={it.link} onChange={(v) => set({ link: v })} />
    </>
  );
  const input = (k, label, hint, placeholder) => (
    <Field label={label} hint={hint}>
      <input value={text[k] || ''} placeholder={placeholder} onChange={(e) => setText(k, e.target.value)} />
    </Field>
  );
  return (
    <>
      <Panel icon={IconMenu} title="Menu atas (header)" desc="Menu yang tampil di bagian paling atas website. Di HP, menu ini masuk ke tombol ☰.">
        <ListEditor items={nav} onChange={setNav} onAdd={newNavItem} addLabel="Tambah menu" collapsed title={(n) => n.label_id || 'Menu'} renderFields={linkRow} />
        <div style={{ marginTop: 14 }}>
          <Toggle checked={isOn(text.show_lang_toggle, true)} onChange={(v) => setText('show_lang_toggle', v ? '1' : '0')} label="Tampilkan tombol bahasa ID / EN" />
        </div>
      </Panel>

      <div className="grid grid-2" style={{ alignItems: 'start' }}>
        <Panel title="Tombol Chat Admin & sosial media" desc="Nomor WhatsApp admin diatur di menu Pengaturan Toko.">
          <Toggle checked={isOn(text.show_wa_float, true)} onChange={(v) => setText('show_wa_float', v ? '1' : '0')} label="Tampilkan tombol hijau “Chat admin” di pojok kanan bawah" />
          {input('wa_float_label', 'Tulisan tombol chat', 'Kosongkan untuk “Chat admin”.', 'Chat admin')}
          {input('instagram_url', 'Link Instagram', null, 'https://instagram.com/…')}
          {input('tiktok_url', 'Link TikTok', null, 'https://tiktok.com/@…')}
          {input('shopee_url', 'Link toko Shopee', null, 'https://shopee.co.id/…')}
          <Link href="/byras/pengaturan" className="section-link">Ubah nomor WhatsApp admin →</Link>
        </Panel>

        <Panel title="Isi footer (bagian paling bawah)">
          <Field label="Warna footer">
            <div className="source-pick">
              {[['dark', 'Gelap (warna utama)'], ['light', 'Terang (putih)']].map(([v, l]) => (
                <label key={v} className={`source-opt ${(text.footer_style || 'dark') === v ? 'on' : ''}`}>
                  <input type="radio" name="footer-style" checked={(text.footer_style || 'dark') === v} onChange={() => setText('footer_style', v)} /> {l}
                </label>
              ))}
            </div>
          </Field>
          <BiText item={text} set={(p) => Object.entries(p).forEach(([k, v]) => setText(k, v))} base="footer_about" label="Deskripsi toko" area />
          {input('footer_address', 'Alamat / kota', 'Boleh dikosongkan.', 'Sleman, Yogyakarta')}
          {input('footer_hours', 'Jam operasional', null, 'Senin–Sabtu, 09.00–18.00')}
          {input('footer_copyright', 'Tulisan hak cipta', 'Kosongkan untuk otomatis. Bisa pakai {year} dan {store}.', '© {year} {store}')}
        </Panel>
      </div>

      <Panel title="Tautan di footer" desc="Daftar link di kolom “Tautan cepat” pada footer.">
        <ListEditor items={footerLinks} onChange={setFooterLinks} onAdd={newNavItem} addLabel="Tambah tautan" collapsed title={(n) => n.label_id || 'Tautan'} renderFields={linkRow} />
      </Panel>
    </>
  );
}

// ── Tab: Katalog & fitur ───────────────────────────────────────────────────
function CatalogTab({ text, setText }) {
  return (
    <div className="grid grid-2" style={{ alignItems: 'start' }}>
      <Panel icon={IconGrid} title="Halaman katalog">
        <Field label="Tampilan awal daftar buku">
          <select value={['grid', 'list', 'table'].includes(text.catalog_default_view) ? text.catalog_default_view : 'grid'} onChange={(e) => setText('catalog_default_view', e.target.value)}>
            <option value="grid">Kotak-kotak bergambar (grid)</option>
            <option value="list">Daftar memanjang (list)</option>
            <option value="table">Tabel ringkas</option>
          </select>
        </Field>
        <Toggle checked={isOn(text.catalog_show_filters, true)} onChange={(v) => setText('catalog_show_filters', v ? '1' : '0')} label="Tampilkan kolom pencarian & filter" />
        <Toggle checked={isOn(text.catalog_show_covers, true)} onChange={(v) => setText('catalog_show_covers', v ? '1' : '0')} label="Tampilkan foto cover di tampilan daftar" />
      </Panel>
      <Panel title="Fitur tambahan">
        <Toggle checked={isOn(text.show_calculator, false)} onChange={(v) => setText('show_calculator', v ? '1' : '0')} label="Tampilkan kalkulator fee buku impor" hint="Kurs & fee diatur di menu Kalkulator Fee." />
        <Field label="Link grup order (WhatsApp/Telegram)" hint="Dipakai jika tombol/menu diarahkan ke “Grup order”.">
          <input value={text.join_group_url || ''} onChange={(e) => setText('join_group_url', e.target.value)} placeholder="https://chat.whatsapp.com/..." />
        </Field>
      </Panel>
    </div>
  );
}

// ── Tab: Halaman tentang ───────────────────────────────────────────────────
function AboutTab({ about, setAbout }) {
  return (
    <Panel
      icon={IconBook}
      title="Halaman Tentang"
      desc="Isi halaman /tentang, termasuk cara order, ketentuan PO, dan pengiriman."
      actions={<Link href="/tentang" target="_blank" className="btn btn-ghost btn-sm">Lihat halaman</Link>}
    >
      <ListEditor
        items={about}
        onChange={setAbout}
        onAdd={newAboutSection}
        addLabel="Tambah bagian"
        collapsed
        title={(sec, i) => sec.title_id || sec.label || `Bagian ${i + 1}`}
        renderFields={(sec, set) => (
          <>
            <BiText item={sec} set={set} base="title" label="Judul" />
            <BiText item={sec} set={set} base="body" label="Isi" area />
          </>
        )}
      />
    </Panel>
  );
}

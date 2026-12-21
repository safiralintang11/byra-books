// Status batch PO/event: diatur admin (soon/open/closed) atau otomatis dari tanggal.
export function eventState(e) {
  if (e?.po_status === 'soon' || e?.po_status === 'open' || e?.po_status === 'closed') return e.po_status;
  const today = new Date().toISOString().slice(0, 10);
  if (e?.ends_on && e.ends_on < today) return 'closed';
  if (e?.starts_on && e.starts_on > today) return 'soon';
  return 'open';
}

export const STATE_ORDER = { open: 0, soon: 1, closed: 2 };
export const STATE_LABEL = { open: 'OPEN', soon: 'SOON', closed: 'CLOSED' };

export const sortBatches = (list) =>
  [...list].sort((a, b) => STATE_ORDER[eventState(a)] - STATE_ORDER[eventState(b)] || String(b.created_at).localeCompare(String(a.created_at)));

// Ringkasan uang sebuah pesanan: total, DP, sudah dibayar, sisa bayar, refund (buku OOS / dibatalkan).
// Dipakai di admin (Pesanan) dan halaman Lacak Pesanan supaya angkanya selalu sama.

export const itemStatus = (item) => item?.item_status || 'active';
export const isOos = (item) => itemStatus(item) === 'oos';
export const isItemCancelled = (item) => itemStatus(item) === 'cancelled';
/** buku yang tidak dihitung lagi di total (OOS atau dibatalkan) */
export const isInactive = (item) => itemStatus(item) !== 'active';

export const PAYMENT_PLANS = { dp50: 'DP 50%', full: 'Lunas 100%' };

export function orderMoney(order, items = []) {
  const n = (v) => Number(v) || 0;
  const line = (i) => n(i.price) * n(i.qty);
  const list = items || [];
  const shipping = n(order?.shipping_cost);
  const gross = list.reduce((s, i) => s + line(i), 0) + shipping; // total awal (semua buku)
  const oosAmount = list.filter(isInactive).reduce((s, i) => s + line(i), 0); // buku OOS + dibatalkan
  const cancelled = order?.status === 'cancelled';
  // pesanan dibatalkan: tidak ada yang perlu dibayar → semua yang sudah dibayar wajib direfund
  const total = cancelled ? 0 : Math.max(gross - oosAmount, 0);
  const paid = n(order?.paid_amount);
  const refunded = n(order?.refunded_amount);
  const net = paid - refunded; // uang pelanggan yang masih kita pegang
  const balance = Math.max(total - net, 0); // sisa yang harus dibayar pelanggan
  const refundPending = Math.max(net - total, 0); // kelebihan bayar yang belum dikembalikan
  const refundDue = refunded + refundPending; // total refund (sudah + belum ditransfer)
  const plan = order?.payment_plan === 'dp50' ? 'dp50' : 'full';
  const dpAmount = plan === 'dp50' ? Math.ceil(total / 2) : total; // tagihan pertama (DP 50% atau lunas)
  const dueNow = Math.max(dpAmount - net, 0); // yang perlu dibayar sekarang (DP belum lengkap)
  const payState = cancelled ? 'cancelled' : total > 0 && net >= total ? 'paid' : net > 0 ? (net >= dpAmount ? 'dp' : 'partial') : 'unpaid';
  const qty = (f) => list.filter(f).reduce((s, i) => s + n(i.qty), 0);
  return {
    gross, oosAmount, cancelled, total, paid, refunded, net, balance, refundDue, refundPending,
    plan, dpAmount, dueNow, payState, shipping,
    activeQty: qty((i) => !isInactive(i)), oosQty: qty(isOos), cancelledQty: qty(isItemCancelled), inactiveQty: qty(isInactive),
  };
}

export const PAY_STATE_LABEL = { unpaid: 'Belum bayar', partial: 'Bayar sebagian', dp: 'DP diterima', paid: 'Lunas', cancelled: 'Dibatalkan' };

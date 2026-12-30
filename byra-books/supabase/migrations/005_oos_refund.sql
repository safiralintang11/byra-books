-- ─────────────────────────────────────────────────────────────────────────────
-- 005: Out of stock (OOS) per buku di pesanan + pembayaran & refund
--   • order_items.item_status : 'active' | 'oos'  (oos = barang tidak didapat → refund)
--   • orders.paid_amount      : total yang sudah dibayar pelanggan (DP / lunas)
--   • orders.refunded_amount  : total refund yang sudah ditransfer balik ke pelanggan
--   • orders.subtotal / total : hanya menghitung buku yang tidak OOS
-- Jalankan sekali di Supabase → SQL Editor. Aman dijalankan ulang.
-- ─────────────────────────────────────────────────────────────────────────────

alter table public.order_items
  add column if not exists item_status text not null default 'active';
alter table public.order_items drop constraint if exists order_items_item_status_check;
alter table public.order_items
  add constraint order_items_item_status_check check (item_status in ('active', 'oos'));

alter table public.orders add column if not exists paid_amount numeric(12,0) not null default 0;
alter table public.orders add column if not exists refunded_amount numeric(12,0) not null default 0;

-- Pesanan hasil migrasi web lama: jumlah yang benar-benar dibayar (DP) tercatat di admin_note
-- ("... dibayar Rp59.750, sisa ..."). Pakai angka itu, JANGAN dianggap lunas.
update public.orders
   set paid_amount = replace(substring(admin_note from 'dibayar Rp([0-9.]+)'), '.', '')::numeric
 where paid_amount = 0 and admin_note ~ 'dibayar Rp[0-9]'
   and status in ('menunggu_pembayaran', 'dibayar', 'diproses', 'dikirim', 'selesai');

-- Pesanan lama lain yang statusnya sudah dibayar/diproses/dikirim/selesai dianggap lunas,
-- supaya pelanggan tidak melihat "sisa bayar" palsu. (Hanya mengisi yang masih 0.)
update public.orders
   set paid_amount = total
 where paid_amount = 0 and status in ('dibayar', 'diproses', 'dikirim', 'selesai')
   and coalesce(admin_note, '') !~ 'dibayar Rp[0-9]';

-- Admin menandai satu buku di pesanan sebagai OOS / tersedia lagi.
-- Total pesanan dihitung ulang otomatis. Stok tidak dikembalikan (barangnya memang tidak ada),
-- tetapi jumlah terjual dikurangi supaya data "terlaris" tetap benar.
create or replace function public.set_item_status(p_item uuid, p_status text)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  i public.order_items%rowtype;
  v_sub numeric;
  v_total numeric;
begin
  if not public.is_admin() then
    raise exception 'Hanya admin yang boleh mengubah status barang';
  end if;
  if p_status not in ('active', 'oos') then
    raise exception 'Status tidak dikenal: %', p_status;
  end if;

  select * into i from public.order_items where id = p_item for update;
  if not found then raise exception 'Barang pesanan tidak ditemukan'; end if;

  if i.item_status <> p_status then
    update public.order_items set item_status = p_status where id = p_item;
    if i.book_id is not null
       and (select status from public.orders where id = i.order_id) <> 'dibatalkan' then
      update public.books
         set sold_count = greatest(sold_count + case when p_status = 'oos' then -i.qty else i.qty end, 0)
       where id = i.book_id;
    end if;
  end if;

  select coalesce(sum(price * qty), 0) into v_sub
    from public.order_items where order_id = i.order_id and item_status = 'active';
  update public.orders
     set subtotal = v_sub, total = v_sub + shipping_cost
   where id = i.order_id
  returning total into v_total;

  return json_build_object('order_id', i.order_id, 'subtotal', v_sub, 'total', v_total);
end;
$$;
revoke all on function public.set_item_status(uuid, text) from public, anon;
grant execute on function public.set_item_status(uuid, text) to authenticated;

-- Batalkan / aktifkan lagi pesanan: abaikan buku yang sudah OOS.
create or replace function public.orders_restore_stock()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
-- Catatan: variabel loop sengaja bernama "it" (bukan "i") supaya tidak bentrok dengan alias tabel
-- di UPDATE ... FROM (PL/pgSQL menolak referensi ambigu "i.qty" → pembatalan pesanan error).
declare
  it record;
  b public.books%rowtype;
begin
  if new.status = 'dibatalkan' and old.status <> 'dibatalkan' then
    update public.books bk
       set stock = case when oi.is_preorder then bk.stock else bk.stock + oi.qty end,
           sold_count = greatest(bk.sold_count - oi.qty, 0)
      from public.order_items oi
     where oi.order_id = new.id and oi.book_id = bk.id and oi.item_status <> 'oos';
  elsif old.status = 'dibatalkan' and new.status <> 'dibatalkan' then
    for it in select * from public.order_items where order_id = new.id and item_status <> 'oos' loop
      if it.book_id is null then continue; end if;
      select * into b from public.books where id = it.book_id for update;
      if not found then continue; end if;
      if not it.is_preorder then
        if b.stock < it.qty then
          raise exception 'Stok "%" tidak cukup (%) untuk mengaktifkan kembali pesanan ini', b.title, b.stock;
        end if;
        update public.books set stock = stock - it.qty, sold_count = sold_count + it.qty where id = b.id;
      else
        update public.books set sold_count = sold_count + it.qty where id = b.id;
      end if;
    end loop;
  end if;
  return new;
end;
$$;

-- Lacak pesanan: tambah info pembayaran, refund, dan status per buku.
create or replace function public.track_order(p_code text, p_phone text)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  o public.orders%rowtype;
  digits text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
begin
  if length(digits) < 6 then return null; end if;
  select * into o from public.orders where upper(code) = upper(trim(p_code));
  if not found then return null; end if;
  if right(regexp_replace(o.phone, '\D', '', 'g'), 8) <> right(digits, 8) then return null; end if;
  return json_build_object(
    'code', o.code, 'customer_name', o.customer_name, 'address', o.address, 'courier', o.courier,
    'subtotal', o.subtotal, 'shipping_cost', o.shipping_cost, 'total', o.total, 'status', o.status,
    'paid_amount', o.paid_amount, 'refunded_amount', o.refunded_amount,
    'tracking_number', o.tracking_number, 'proof_url', o.proof_url, 'created_at', o.created_at,
    'updated_at', o.updated_at,
    'items', coalesce((select json_agg(json_build_object(
                'book_id', i.book_id, 'title', i.title, 'price', i.price, 'qty', i.qty,
                'is_preorder', i.is_preorder, 'item_status', i.item_status,
                'author', b.author, 'cover_url', b.cover_url,
                'book_status', b.status, 'stock', b.stock, 'isbn', b.isbn
              ) order by i.id)
              from public.order_items i left join public.books b on b.id = i.book_id
              where i.order_id = o.id), '[]'::json)
  );
end;
$$;
grant execute on function public.track_order(text, text) to anon, authenticated;

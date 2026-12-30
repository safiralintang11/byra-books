-- ─────────────────────────────────────────────────────────────────────────────
-- 006: Feedback klien
--   1. Kode customer tetap (BYR-AU8989) — satu kode per pelanggan (nomor WA), dipakai lacak
--      semua pesanannya. Nomor pesanan (orders.code) tetap ada untuk admin.
--   2. Pilihan pembayaran DP 50% / Lunas (orders.payment_plan).
--   3. Batal per judul buku (order_items.item_status = 'cancelled'), selain 'oos'.
--   4. Harga manual per pelanggan/reseller (set_item_price).
--   5. Status pesanan baru: received → ordered → in_transit → arrived → packed → shipped, + cancelled.
--   6. Batch PO di event (batch, po_status soon/open/closed, shipping_status, eta) + batch tiap buku pesanan.
-- WAJIB dijalankan SETELAH 005_oos_refund.sql. Aman dijalankan ulang.
-- ─────────────────────────────────────────────────────────────────────────────

-- ---------- helper ----------
create or replace function public.phone_key(p text)
returns text language sql immutable as $$
  -- null bila nomor terlalu pendek/kosong → tidak pernah digabung dengan pelanggan lain
  select nullif(right(regexp_replace(coalesce(p, ''), '\D', '', 'g'), 9), '')
   where length(regexp_replace(coalesce(p, ''), '\D', '', 'g')) >= 6;
$$;

create or replace function public.gen_customer_code(p_name text)
returns text
language plpgsql
set search_path = public
as $$
declare
  pre text := rpad(upper(left(regexp_replace(coalesce(p_name, ''), '[^A-Za-z]', '', 'g'), 2)), 2, 'X');
  c text;
begin
  loop
    c := 'BYR-' || pre || lpad((floor(random() * 10000))::int::text, 4, '0');
    exit when not exists (select 1 from public.orders where customer_code = c);
  end loop;
  return c;
end;
$$;

-- ---------- kolom baru ----------
alter table public.orders add column if not exists customer_code text;
alter table public.orders add column if not exists payment_plan text not null default 'full';
alter table public.orders drop constraint if exists orders_payment_plan_check;
alter table public.orders add constraint orders_payment_plan_check check (payment_plan in ('dp50', 'full'));
create index if not exists orders_customer_code_idx on public.orders (customer_code);

alter table public.order_items add column if not exists batch text;
alter table public.order_items drop constraint if exists order_items_item_status_check;
alter table public.order_items
  add constraint order_items_item_status_check check (item_status in ('active', 'oos', 'cancelled'));

alter table public.events add column if not exists batch text;
alter table public.events add column if not exists po_status text;            -- null = otomatis dari tanggal
alter table public.events add column if not exists shipping_status text;
alter table public.events add column if not exists eta text;
alter table public.events drop constraint if exists events_po_status_check;
alter table public.events add constraint events_po_status_check check (po_status is null or po_status in ('soon', 'open', 'closed'));

-- ---------- status pesanan baru ----------
-- trigger stok dimatikan sementara supaya penggantian nama status tidak memicu kembalikan/potong stok
alter table public.orders disable trigger trg_orders_restore;
alter table public.orders drop constraint if exists orders_status_check;
-- 'diproses' dirinci memakai "Status lama: ..." di admin_note (migrasi web lama).
-- Status campuran ("In transit, Ordered ...") memakai tahap paling awal.
-- Yang baru dibayar sebagian ditandai DP 50%.
update public.orders set
  payment_plan = case when paid_amount > 0 and paid_amount < total then 'dp50' else payment_plan end,
  status = case status
    when 'menunggu_pembayaran' then 'received'
    when 'dibayar' then 'received'
    when 'diproses' then case
      when admin_note ~* 'Status lama:.*Ordered from' then 'ordered'
      when admin_note ~* 'Status lama:.*In transit' then 'in_transit'
      when admin_note ~* 'Status lama:.*Arrived at warehouse' then 'arrived'
      when admin_note ~* 'Status lama:.*Packed' then 'packed'
      else 'ordered' end
    when 'dikirim' then 'shipped'
    when 'selesai' then 'shipped'
    when 'dibatalkan' then 'cancelled'
    else status end
 where status in ('menunggu_pembayaran', 'dibayar', 'diproses', 'dikirim', 'selesai', 'dibatalkan');
alter table public.orders alter column status set default 'received';
alter table public.orders add constraint orders_status_check
  check (status in ('received', 'ordered', 'in_transit', 'arrived', 'packed', 'shipped', 'cancelled'));
alter table public.orders enable trigger trg_orders_restore;

-- ---------- isi kode customer untuk pesanan lama (satu kode per nomor WA) ----------
-- Kode lama sudah berbentuk BYR-AU8989 / BYR-AU8989-1130 → pertahankan BYR-AU8989 yang sudah
-- dikenal pelanggan. Kode baru hanya dibuat untuk pesanan yang tidak punya kode seperti itu.
update public.orders set customer_code = substring(upper(code) from '^(BYR-[A-Z]{2}[0-9]{4})(-|$)')
 where customer_code is null and upper(code) ~ '^BYR-[A-Z]{2}[0-9]{4}(-|$)';

do $$
declare
  r record;
  c text;
begin
  -- nomor tidak valid: tiap pesanan dapat kode sendiri
  for r in select id, customer_name from public.orders where customer_code is null and public.phone_key(phone) is null loop
    update public.orders set customer_code = public.gen_customer_code(r.customer_name) where id = r.id;
  end loop;
  for r in
    select distinct on (public.phone_key(phone)) public.phone_key(phone) as k, customer_name
      from public.orders
     where customer_code is null and public.phone_key(phone) is not null
     order by public.phone_key(phone), created_at
  loop
    c := null;
    select customer_code into c from public.orders
     where public.phone_key(phone) = r.k and customer_code is not null limit 1;
    if c is null then c := public.gen_customer_code(r.customer_name); end if;
    update public.orders set customer_code = c where public.phone_key(phone) = r.k and customer_code is null;
  end loop;
end $$;

-- ---------- buat pesanan ----------
create or replace function public.create_order(p jsonb)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_items jsonb := p -> 'items';
  v_item jsonb;
  v_book public.books%rowtype;
  v_qty int;
  v_price numeric;
  v_subtotal numeric := 0;
  v_code text;
  v_cc text;
  v_order_id uuid;
  v_has_po boolean := false;
  v_batch text;
  v_digits text := regexp_replace(coalesce(p ->> 'phone', ''), '\D', '', 'g');
begin
  if coalesce(trim(p ->> 'customer_name'), '') = '' or coalesce(trim(p ->> 'phone'), '') = ''
     or coalesce(trim(p ->> 'address'), '') = '' then
    raise exception 'Nama, nomor WhatsApp, dan alamat wajib diisi';
  end if;
  if length(v_digits) < 9 or length(v_digits) > 15 then
    raise exception 'Nomor WhatsApp tidak valid (9–15 angka)';
  end if;
  if v_items is null or jsonb_array_length(v_items) = 0 then
    raise exception 'Keranjang kosong';
  end if;

  -- pelanggan lama (nomor WA sama) memakai kode customer yang sama
  select customer_code into v_cc from public.orders
   where public.phone_key(phone) = public.phone_key(p ->> 'phone') and customer_code is not null
   order by created_at limit 1;
  if v_cc is null then v_cc := public.gen_customer_code(p ->> 'customer_name'); end if;

  v_code := 'BYRA-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));
  while exists (select 1 from public.orders where code = v_code) loop
    v_code := 'BYRA-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));
  end loop;

  insert into public.orders (code, customer_code, customer_name, phone, email, address, city, courier, notes, status)
  values (v_code, v_cc, trim(p ->> 'customer_name'), trim(p ->> 'phone'), nullif(trim(p ->> 'email'), ''),
          trim(p ->> 'address'), nullif(trim(p ->> 'city'), ''), nullif(trim(p ->> 'courier'), ''),
          nullif(trim(p ->> 'notes'), ''), 'received')
  returning id into v_order_id;

  for v_item in select * from jsonb_array_elements(v_items) loop
    v_qty := least(greatest((v_item ->> 'qty')::int, 1), 999);
    select * into v_book from public.books
      where id = (v_item ->> 'book_id')::uuid and is_active for update;
    if not found then
      raise exception 'Buku tidak ditemukan atau sudah tidak dijual';
    end if;
    if v_book.status = 'ready' then
      if v_book.stock < v_qty then
        raise exception 'Stok "%" tidak cukup (sisa %)', v_book.title, v_book.stock;
      end if;
      update public.books set stock = stock - v_qty, sold_count = sold_count + v_qty where id = v_book.id;
    else
      v_has_po := true;
      update public.books set sold_count = sold_count + v_qty where id = v_book.id;
    end if;
    v_price := case when v_book.discount_price is not null and v_book.discount_price < v_book.price
                    then v_book.discount_price else v_book.price end;
    v_batch := null;
    if v_book.event_id is not null then
      select e.title || coalesce(' — Batch ' || nullif(trim(e.batch), ''), '') into v_batch
        from public.events e where e.id = v_book.event_id;
    end if;
    insert into public.order_items (order_id, book_id, title, price, qty, is_preorder, batch)
    values (v_order_id, v_book.id, v_book.title, v_price, v_qty, v_book.status = 'preorder', v_batch);
    v_subtotal := v_subtotal + v_price * v_qty;
  end loop;

  update public.orders
     set subtotal = v_subtotal, total = v_subtotal,
         payment_plan = case when v_has_po and p ->> 'payment_plan' = 'dp50' then 'dp50' else 'full' end
   where id = v_order_id;
  return json_build_object('code', v_code, 'customer_code', v_cc, 'total', v_subtotal,
                           'payment_plan', case when v_has_po and p ->> 'payment_plan' = 'dp50' then 'dp50' else 'full' end);
end;
$$;
grant execute on function public.create_order(jsonb) to anon, authenticated;

-- ---------- hitung ulang total pesanan (hanya buku aktif) ----------
create or replace function public.recalc_order(p_order uuid)
returns numeric
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sub numeric;
  v_total numeric;
begin
  select coalesce(sum(price * qty), 0) into v_sub
    from public.order_items where order_id = p_order and item_status = 'active';
  update public.orders set subtotal = v_sub, total = v_sub + shipping_cost
   where id = p_order returning total into v_total;
  return v_total;
end;
$$;
revoke all on function public.recalc_order(uuid) from public, anon, authenticated;

-- ---------- status per buku: active / oos / cancelled ----------
--   oos       : barang tidak didapat → tidak dihitung, stok TIDAK dikembalikan
--   cancelled : judul dibatalkan     → tidak dihitung, stok ready DIKEMBALIKAN
create or replace function public.set_item_status(p_item uuid, p_status text)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  it public.order_items%rowtype;
  v_order_status text;
  v_total numeric;
  v_was_active boolean;
  v_now_active boolean;
begin
  if not public.is_admin() then
    raise exception 'Hanya admin yang boleh mengubah status barang';
  end if;
  if p_status not in ('active', 'oos', 'cancelled') then
    raise exception 'Status tidak dikenal: %', p_status;
  end if;

  select * into it from public.order_items where id = p_item for update;
  if not found then raise exception 'Barang pesanan tidak ditemukan'; end if;
  select status into v_order_status from public.orders where id = it.order_id;

  if it.item_status <> p_status then
    v_was_active := it.item_status = 'active';
    v_now_active := p_status = 'active';
    if it.book_id is not null and v_order_status <> 'cancelled' then
      -- jumlah terjual
      if v_was_active and not v_now_active then
        update public.books set sold_count = greatest(sold_count - it.qty, 0) where id = it.book_id;
      elsif not v_was_active and v_now_active then
        update public.books set sold_count = sold_count + it.qty where id = it.book_id;
      end if;
      -- stok (hanya buku ready)
      if not it.is_preorder then
        if p_status = 'cancelled' then
          update public.books set stock = stock + it.qty where id = it.book_id;
        elsif it.item_status = 'cancelled' then
          if (select stock from public.books where id = it.book_id) < it.qty then
            raise exception 'Stok "%" tidak cukup untuk mengaktifkan lagi buku ini', it.title;
          end if;
          update public.books set stock = stock - it.qty where id = it.book_id;
        end if;
      end if;
    end if;
    update public.order_items set item_status = p_status where id = p_item;
  end if;

  v_total := public.recalc_order(it.order_id);
  return json_build_object('order_id', it.order_id, 'total', v_total);
end;
$$;
revoke all on function public.set_item_status(uuid, text) from public, anon;
grant execute on function public.set_item_status(uuid, text) to authenticated;

-- ---------- harga manual per buku (reseller / harga khusus) ----------
create or replace function public.set_item_price(p_item uuid, p_price numeric)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order uuid;
  v_total numeric;
begin
  if not public.is_admin() then
    raise exception 'Hanya admin yang boleh mengubah harga';
  end if;
  if p_price is null or p_price < 0 then
    raise exception 'Harga tidak valid';
  end if;
  update public.order_items set price = round(p_price) where id = p_item returning order_id into v_order;
  if v_order is null then raise exception 'Barang pesanan tidak ditemukan'; end if;
  v_total := public.recalc_order(v_order);
  return json_build_object('order_id', v_order, 'total', v_total);
end;
$$;
revoke all on function public.set_item_price(uuid, numeric) from public, anon;
grant execute on function public.set_item_price(uuid, numeric) to authenticated;

-- ---------- batal / aktifkan lagi pesanan (status 'cancelled') ----------
create or replace function public.orders_restore_stock()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  it record;
  b public.books%rowtype;
begin
  if new.status = 'cancelled' and old.status <> 'cancelled' then
    update public.books bk
       set stock = case when oi.is_preorder then bk.stock else bk.stock + oi.qty end,
           sold_count = greatest(bk.sold_count - oi.qty, 0)
      from public.order_items oi
     where oi.order_id = new.id and oi.book_id = bk.id and oi.item_status = 'active';
  elsif old.status = 'cancelled' and new.status <> 'cancelled' then
    for it in select * from public.order_items where order_id = new.id and item_status = 'active' loop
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

-- ---------- lacak: kode customer (atau nomor pesanan lama) + nomor WA → semua pesanan ----------
create or replace function public.track_order(p_code text, p_phone text)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  digits text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_cc text;
  v_name text;
begin
  if length(digits) < 6 then return null; end if;
  select customer_code, customer_name into v_cc, v_name from public.orders
   where (upper(customer_code) = upper(trim(p_code)) or upper(code) = upper(trim(p_code)))
     and right(regexp_replace(phone, '\D', '', 'g'), 8) = right(digits, 8)
   order by created_at desc limit 1;
  if v_cc is null then return null; end if;

  return json_build_object(
    'customer_code', v_cc,
    'customer_name', v_name,
    'orders', coalesce((select json_agg(json_build_object(
        'code', o.code, 'status', o.status, 'payment_plan', o.payment_plan,
        'address', o.address, 'courier', o.courier,
        'subtotal', o.subtotal, 'shipping_cost', o.shipping_cost, 'total', o.total,
        'paid_amount', o.paid_amount, 'refunded_amount', o.refunded_amount,
        'tracking_number', o.tracking_number, 'proof_url', o.proof_url,
        'created_at', o.created_at, 'updated_at', o.updated_at,
        'items', coalesce((select json_agg(json_build_object(
                    'book_id', i.book_id, 'title', i.title, 'price', i.price, 'qty', i.qty,
                    'is_preorder', i.is_preorder, 'item_status', i.item_status, 'batch', i.batch,
                    'author', b.author, 'cover_url', b.cover_url,
                    'book_status', b.status, 'stock', b.stock, 'isbn', b.isbn
                  ) order by i.id)
                  from public.order_items i left join public.books b on b.id = i.book_id
                  where i.order_id = o.id), '[]'::json)
      ) order by o.created_at desc)
      from public.orders o
     where o.customer_code = v_cc
       and right(regexp_replace(o.phone, '\D', '', 'g'), 8) = right(digits, 8)), '[]'::json)
  );
end;
$$;
grant execute on function public.track_order(text, text) to anon, authenticated;

-- ---------- kode customer otomatis untuk SEMUA pesanan baru (termasuk import order lama) ----------
create or replace function public.orders_fill_customer_code()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.customer_code is null or trim(new.customer_code) = '' then
    if public.phone_key(new.phone) is not null then
      select customer_code into new.customer_code from public.orders
       where public.phone_key(phone) = public.phone_key(new.phone) and customer_code is not null
       order by created_at limit 1;
    end if;
    if new.customer_code is null then
      new.customer_code := public.gen_customer_code(new.customer_name);
    end if;
  else
    new.customer_code := upper(trim(new.customer_code));
  end if;
  return new;
end;
$$;
drop trigger if exists trg_orders_customer_code on public.orders;
create trigger trg_orders_customer_code before insert on public.orders
  for each row execute function public.orders_fill_customer_code();

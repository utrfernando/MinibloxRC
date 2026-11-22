-- Auto-link products to supplier purchases by invoice number.
-- product_costs.invoice_no  <->  purchases.reference  (case/space-insensitive)
-- Linking only adds a purchase_items row; it never changes any stock.

alter table public.purchase_items add column if not exists auto_linked boolean not null default false;

create or replace function public.link_product_to_purchase(p_product uuid) returns void
language plpgsql security definer set search_path = public as $$
declare c record; pu record; stock int; cost numeric;
begin
  select * into c from public.product_costs where product_id = p_product;
  if not found or c.invoice_no is null or btrim(c.invoice_no) = '' then return; end if;
  for pu in select id from public.purchases where lower(btrim(reference)) = lower(btrim(c.invoice_no)) loop
    if not exists (select 1 from public.purchase_items where purchase_id = pu.id and product_id = p_product) then
      select stock_quantity into stock from public.products where id = p_product;
      cost := case when coalesce(c.supplier_cost,0) > 0 then c.supplier_cost else coalesce(c.landed_cost,0) end;
      insert into public.purchase_items (purchase_id, product_id, quantity, unit_cost, auto_linked)
      values (pu.id, p_product, greatest(coalesce(stock,0),1), cost, true);
    end if;
  end loop;
end $$;

-- a product gets (or changes) its invoice number -> link it
create or replace function public.trg_costs_link() returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.link_product_to_purchase(new.product_id);
  return null;
end $$;
drop trigger if exists product_costs_auto_link on public.product_costs;
create trigger product_costs_auto_link after insert or update of invoice_no on public.product_costs
  for each row execute function public.trg_costs_link();

-- a purchase is recorded (or its invoice number is fixed) -> link every product carrying that number
create or replace function public.trg_purchase_link() returns trigger language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if new.reference is null or btrim(new.reference) = '' then return null; end if;
  for r in select product_id from public.product_costs where lower(btrim(invoice_no)) = lower(btrim(new.reference)) loop
    perform public.link_product_to_purchase(r.product_id);
  end loop;
  return null;
end $$;
drop trigger if exists purchases_auto_link on public.purchases;
create trigger purchases_auto_link after insert or update of reference on public.purchases
  for each row execute function public.trg_purchase_link();

-- when real lines are entered for a product that was auto-linked, the real line replaces the automatic one
create or replace function public.trg_item_replace_auto() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not new.auto_linked then
    delete from public.purchase_items where purchase_id = new.purchase_id and product_id = new.product_id and auto_linked;
  end if;
  return new;
end $$;
drop trigger if exists purchase_items_replace_auto on public.purchase_items;
create trigger purchase_items_replace_auto before insert on public.purchase_items
  for each row execute function public.trg_item_replace_auto();

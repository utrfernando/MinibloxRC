-- Auto-link fixes:
--  1. the quantity of an automatic line is what was actually received (sum of 'purchase' stock entries),
--     falling back to current stock, then 1 -- so a sold-out product is not linked as 1 piece
--  2. changing or clearing a product's invoice number removes its old AUTOMATIC link (hand-made lines are never touched)

create or replace function public.link_product_to_purchase(p_product uuid) returns void
language plpgsql security definer set search_path = public as $$
declare c record; pu record; qty int; cost numeric;
begin
  select * into c from public.product_costs where product_id = p_product;
  if not found or c.invoice_no is null or btrim(c.invoice_no) = '' then return; end if;
  select coalesce(nullif(sum(quantity_change) filter (where reason = 'purchase' and quantity_change > 0), 0),
                  nullif((select stock_quantity from public.products where id = p_product), 0), 1)::int
    into qty from public.inventory_transactions where product_id = p_product;
  qty := coalesce(qty, nullif((select stock_quantity from public.products where id = p_product), 0), 1);
  cost := case when coalesce(c.supplier_cost,0) > 0 then c.supplier_cost else coalesce(c.landed_cost,0) end;
  for pu in select id from public.purchases where lower(btrim(reference)) = lower(btrim(c.invoice_no)) loop
    if not exists (select 1 from public.purchase_items where purchase_id = pu.id and product_id = p_product) then
      insert into public.purchase_items (purchase_id, product_id, quantity, unit_cost, auto_linked)
      values (pu.id, p_product, qty, cost, true);
    end if;
  end loop;
end $$;

create or replace function public.trg_costs_link() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and old.invoice_no is distinct from new.invoice_no
     and old.invoice_no is not null and btrim(old.invoice_no) <> '' then
    delete from public.purchase_items pi using public.purchases pu
     where pi.purchase_id = pu.id and pi.product_id = new.product_id and pi.auto_linked
       and lower(btrim(pu.reference)) = lower(btrim(old.invoice_no));
  end if;
  perform public.link_product_to_purchase(new.product_id);
  return null;
end $$;

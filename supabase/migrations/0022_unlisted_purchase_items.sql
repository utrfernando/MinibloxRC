-- Purchase first, list later: a purchase line can be an item that is not a product yet.
-- Such a line has a name (and optional colour) instead of a product; it adds no stock until it is listed.
-- Listing the product later attaches the line (product_id gets filled in).

alter table public.purchase_items alter column product_id drop not null;
alter table public.purchase_items add column if not exists item_name text;
alter table public.purchase_items add column if not exists item_colour text;
alter table public.purchase_items drop constraint if exists purchase_items_has_product_or_name;
alter table public.purchase_items add constraint purchase_items_has_product_or_name
  check (product_id is not null or length(btrim(coalesce(item_name, ''))) > 0);

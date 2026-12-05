-- =====================================================================
-- 0024: product reviews from real buyers
--
-- A signed-in customer can rate a product only after an order of theirs
-- containing it is marked "delivered". One review per customer per product
-- (sending again edits it). Reviews show on the product page at once;
-- an admin can hide or delete any of them.
--
-- Run once in Supabase: SQL Editor > New query > paste > Run.
-- =====================================================================

create table public.product_reviews (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  order_id uuid references public.orders(id) on delete set null,
  rating int not null check (rating between 1 and 5),
  comment text not null default '' check (char_length(comment) <= 1000),
  display_name text not null,
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  unique (user_id, product_id)
);
create index idx_product_reviews_product on public.product_reviews(product_id, created_at desc);

alter table public.product_reviews enable row level security;

create policy "reviews_read" on public.product_reviews for select using (not hidden or public.is_admin());
create policy "reviews_admin_update" on public.product_reviews for update using (public.is_admin()) with check (public.is_admin());
create policy "reviews_admin_delete" on public.product_reviews for delete using (public.is_admin());

-- No direct inserts: customers go through submit_review(). user_id / order_id are never readable from the website.
revoke all on public.product_reviews from anon, authenticated;
grant select (id, product_id, rating, comment, display_name, hidden, created_at) on public.product_reviews to anon, authenticated;
grant update (hidden), delete on public.product_reviews to authenticated;

create or replace function public.submit_review(p_product uuid, p_rating int, p_comment text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order uuid;
  v_name text;
  v_first text;
  v_last text;
begin
  if auth.uid() is null then raise exception 'Please sign in to write a review.'; end if;
  if p_rating is null or p_rating < 1 or p_rating > 5 then raise exception 'Choose between 1 and 5 stars.'; end if;
  if char_length(coalesce(btrim(p_comment), '')) > 1000 then raise exception 'Please keep the review under 1000 characters.'; end if;

  select o.id, o.customer_name into v_order, v_name
    from public.orders o
    join public.order_items i on i.order_id = o.id
   where o.user_id = auth.uid() and o.status = 'delivered' and i.product_id = p_product
   order by o.placed_at desc
   limit 1;
  if v_order is null then raise exception 'You can review this once your order for it has been delivered.'; end if;

  -- Public name: first name and initial only
  v_first := split_part(btrim(coalesce(v_name, '')), ' ', 1);
  v_last := nullif(split_part(btrim(coalesce(v_name, '')), ' ', 2), '');
  v_name := coalesce(nullif(left(v_first, 30), ''), 'Customer') || coalesce(' ' || upper(left(v_last, 1)) || '.', '');

  insert into public.product_reviews (product_id, user_id, order_id, rating, comment, display_name)
  values (p_product, auth.uid(), v_order, p_rating, coalesce(btrim(p_comment), ''), v_name)
  on conflict (user_id, product_id) do update
    set rating = excluded.rating, comment = excluded.comment, order_id = excluded.order_id,
        display_name = excluded.display_name, created_at = now();   -- "hidden" stays as the admin left it
end;
$$;

revoke execute on function public.submit_review(uuid, int, text) from public, anon;
grant execute on function public.submit_review(uuid, int, text) to authenticated;

-- The signed-in customer's own reviews, so the order page can show and edit them.
create or replace function public.my_reviews()
returns table (product_id uuid, rating int, comment text)
language sql
stable
security definer
set search_path = public
as $$
  select product_id, rating, comment from public.product_reviews where user_id = auth.uid();
$$;

revoke execute on function public.my_reviews() from public, anon;
grant execute on function public.my_reviews() to authenticated;

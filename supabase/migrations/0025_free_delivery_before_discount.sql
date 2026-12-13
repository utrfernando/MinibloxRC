-- Free delivery now goes by the basket total BEFORE the discount code is taken off.
-- Before this, a Rs. 3,000 basket with a 10% code fell under the free-delivery limit,
-- so the customer paid Rs. 3,050 instead of Rs. 3,000.
--
-- Changes only that one line of the live place_order function. If the line is not there
-- exactly once, it stops with an error and changes nothing. Existing orders are not touched.
do $migration$
declare
  v_old constant text := 'if v_subtotal - v_discount >= v_free_threshold then';
  v_new constant text := 'if v_subtotal >= v_free_threshold then';
  v_def text := pg_get_functiondef('public.place_order(jsonb)'::regprocedure);
begin
  if position(v_new in v_def) > 0 and position(v_old in v_def) = 0 then
    raise notice 'place_order already uses the total before discount; nothing to do.';
    return;
  end if;
  if (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 1 then
    raise exception 'place_order is not the expected version; nothing was changed.';
  end if;
  execute replace(v_def, v_old, v_new);
end
$migration$;

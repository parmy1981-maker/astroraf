-- AstroRaf.be — testbestellingen niet meetellen als verkoop in de statistieken.
-- Run dit in de Supabase SQL-editor na 0023, en vóór de opkuis in 0024.
-- Nieuwe testbestellingen worden automatisch gemarkeerd (api/checkout/create-payment.js).
alter table public.shop_orders add column if not exists is_test boolean not null default false;

create or replace function public.get_site_stats(p_days int default 30)
returns jsonb
language plpgsql
security definer
set search_path = public
stable
as $$
declare
  v_today date := (now() at time zone 'Europe/Brussels')::date;
  v_from date;
begin
  if not is_admin() then return null; end if;
  v_from := case when p_days is null then date '2000-01-01' else v_today - (greatest(p_days, 1) - 1) end;

  return jsonb_build_object(
    'today', v_today,
    'since', (select min(day) from site_stats),
    'visits', (select coalesce(jsonb_agg(jsonb_build_object('day', day, 'total', total) order by day), '[]')
               from site_stats where kind = 'visit' and day >= v_from),
    'campaigns', (select coalesce(jsonb_agg(jsonb_build_object('name', c.item, 'total', c.n) order by c.n desc, c.item), '[]')
                  from (select item, sum(total) as n from site_stats
                        where kind = 'campaign' and day >= v_from group by item) c),
    'products', (select coalesce(jsonb_agg(jsonb_build_object(
                    'title', coalesce(p.title_nl, c.name_nl),
                    'number', p.product_number,
                    'views', coalesce(vw.n, 0),
                    'likes', coalesce(lk.n, 0),
                    'sold', coalesce(sl.n, 0))), '[]')
                 from shop_products p
                 join shop_categories c on c.id = p.category_id
                 left join (select item, sum(total) as n from site_stats
                            where kind = 'product' and day >= v_from group by item) vw on vw.item = p.id::text
                 left join (select product_id, count(*) as n from shop_product_likes
                            where (created_at at time zone 'Europe/Brussels')::date >= v_from group by product_id) lk on lk.product_id = p.id
                 left join (select i.product_id, sum(i.qty) as n from shop_order_items i
                            join shop_orders o on o.id = i.order_id
                            where o.status = 'paid' and not o.is_test
                              and (coalesce(o.paid_at, o.created_at) at time zone 'Europe/Brussels')::date >= v_from
                            group by i.product_id) sl on sl.product_id = p.id),
    'albums', (select coalesce(jsonb_agg(jsonb_build_object('title', a.name_nl, 'views', s.n) order by s.n desc), '[]')
               from (select item, sum(total) as n from site_stats
                     where kind = 'album' and day >= v_from group by item) s
               join albums a on a.slug = s.item)
  );
end;
$$;
revoke all on function public.get_site_stats(int) from public, anon;
grant execute on function public.get_site_stats(int) to authenticated;

-- AstroRaf.be — statistieken: ook elke foto in een album tellen en tonen.
-- Run dit in de Supabase SQL-editor na 0026.
alter table public.site_stats drop constraint if exists site_stats_kind_check;
alter table public.site_stats add constraint site_stats_kind_check
  check (kind in ('visit', 'campaign', 'product', 'album', 'photo'));

create or replace function public.record_stat(p_kind text, p_item text default '')
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_day date := (now() at time zone 'Europe/Brussels')::date;
  v_item text := coalesce(p_item, '');
begin
  -- Beheerders en editors tellen nooit mee.
  if is_editor() then return; end if;

  -- Enkel bestaande zaken tellen, zodat niemand de tabel met rommel kan vullen.
  if p_kind = 'visit' then
    v_item := '';
  elsif p_kind = 'product' then
    if not exists (select 1 from shop_products where id::text = v_item) then return; end if;
  elsif p_kind = 'album' then
    if not exists (select 1 from albums where slug = v_item) then return; end if;
  elsif p_kind = 'photo' then
    if not exists (select 1 from album_photos where id::text = v_item) then return; end if;
  elsif p_kind = 'campaign' then
    v_item := lower(v_item);
    if v_item !~ '^[a-z0-9_-]{1,40}$' then return; end if;
    if not exists (select 1 from site_stats where day = v_day and kind = 'campaign' and item = v_item)
       and (select count(*) from site_stats where day = v_day and kind = 'campaign') >= 20 then
      return;
    end if;
  else
    return;
  end if;

  insert into site_stats as s (day, kind, item, total) values (v_day, p_kind, v_item, 1)
  on conflict (day, kind, item) do update set total = s.total + 1;
end;
$$;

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
    -- Hartjes van foto's: altijd het totaal (photo_like_counts kent geen datum).
    'albums', (select coalesce(jsonb_agg(jsonb_build_object(
                    'title', a.name_nl,
                    'views', coalesce(s.n, 0),
                    'likes', coalesce(ph.likes, 0),
                    'photos', coalesce(ph.photos, '[]')) order by coalesce(s.n, 0) desc, a.name_nl), '[]')
               from albums a
               left join (select item, sum(total) as n from site_stats
                          where kind = 'album' and day >= v_from group by item) s on s.item = a.slug
               left join (select f.album_id, sum(coalesce(k.like_count, 0)) as likes,
                                 jsonb_agg(jsonb_build_object(
                                   'title', f.caption_nl,
                                   'path', f.storage_path,
                                   'views', coalesce(v.n, 0),
                                   'likes', coalesce(k.like_count, 0)) order by coalesce(v.n, 0) desc, f.sort_order) as photos
                          from album_photos f
                          left join (select item, sum(total) as n from site_stats
                                     where kind = 'photo' and day >= v_from group by item) v on v.item = f.id::text
                          left join photo_like_counts k on k.photo_id::text = coalesce(f.like_id, f.id::text)
                          group by f.album_id) ph on ph.album_id = a.id)
  );
end;
$$;
revoke all on function public.get_site_stats(int) from public, anon;
grant execute on function public.get_site_stats(int) to authenticated;

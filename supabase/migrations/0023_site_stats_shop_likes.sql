-- AstroRaf.be — statistieken voor admins + hartjes op shopartikelen.
-- Run dit in de Supabase SQL-editor (project fqjlfonsdazjwgwchvko) na 0022.

-- 1. Tellingen per dag. Enkel aantallen: geen bezoeker-id, IP of sessie.
--    kind 'visit'    -> item ''             (iemand komt op de site binnen)
--    kind 'campaign' -> item 'flyer'        (binnengekomen via ?via=flyer)
--    kind 'product'  -> item shop_products.id (artikel geopend)
--    kind 'album'    -> item albums.slug    (album geopend)
create table public.site_stats (
  day date not null,
  kind text not null check (kind in ('visit', 'campaign', 'product', 'album')),
  item text not null default '',
  total int not null default 0,
  primary key (day, kind, item)
);
-- Geen policies en geen rechten: enkel bereikbaar via de 2 functies hieronder.
alter table public.site_stats enable row level security;
revoke all on public.site_stats from anon, authenticated;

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
revoke all on function public.record_stat(text, text) from public;
grant execute on function public.record_stat(text, text) to anon, authenticated;

-- 2. Hartjes op shopartikelen: 1 per (anonieme) sessie per artikel, zoals bij foto's.
create table public.shop_product_likes (
  product_id uuid not null references public.shop_products(id) on delete cascade,
  visitor_id uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  primary key (product_id, visitor_id)
);
alter table public.shop_product_likes enable row level security;
create policy "shop_product_likes_own_select" on public.shop_product_likes
  for select to authenticated using (visitor_id = auth.uid());
create policy "shop_product_likes_own_insert" on public.shop_product_likes
  for insert to authenticated with check (visitor_id = auth.uid());
create policy "shop_product_likes_own_delete" on public.shop_product_likes
  for delete to authenticated using (visitor_id = auth.uid());
revoke all on public.shop_product_likes from anon, authenticated;
grant select, insert, delete on public.shop_product_likes to authenticated;

-- Enkel het aantal per artikel is publiek, niet wie het hartje gaf.
create or replace function public.get_shop_like_counts()
returns table (product_id uuid, like_count bigint)
language sql
security definer
set search_path = public
stable
as $$
  select l.product_id, count(*) from public.shop_product_likes l group by l.product_id;
$$;
revoke all on function public.get_shop_like_counts() from public;
grant execute on function public.get_shop_like_counts() to anon, authenticated;

-- 3. Het overzicht, enkel voor admins (anders null). p_days null = alles.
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
    -- Nieuw = eerste dag valt in deze periode. Terugkerend = kwam in deze
    -- periode langs op een latere dag dan zijn eerste.
    'new_visitors', (select count(*) from (select min(day) as first_day from site_visits group by visitor_key) f
                     where f.first_day >= v_from),
    'returning_visitors', (select count(distinct v.visitor_key) from site_visits v
                           where v.day >= v_from and exists (
                             select 1 from site_visits e where e.visitor_key = v.visitor_key and e.day < v.day)),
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
                            where o.status = 'paid'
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

-- AstroRaf.be — voorraadbeheer per artikel/type + productietijd per rubriek.
-- Run dit in de Supabase SQL-editor na 0015_shop_orders_lang.sql.

-- 1. Voorraadaantal. NULL = niet bijgehouden door de editor (niets getoond,
-- gedrag blijft exact zoals vandaag voor elk bestaand artikel); 0 of hoger
-- = effectief bijgehouden, 0 betekent "niet op voorraad" op de shoppagina.
alter table public.shop_product_field_prices
  add column stock_qty integer check (stock_qty is null or stock_qty >= 0);

alter table public.shop_products
  add column stock_qty integer check (stock_qty is null or stock_qty >= 0);

-- 2. Productietijd per rubriek (bv. "3 weken"), getoond op de shoppagina
-- i.p.v. de groene voorraad-badge zodra een type/artikel op 0 staat. Leeg
-- = geen melding. Per taal zoals de rubrieknaam zelf (name_nl/en/fr/de).
alter table public.shop_categories
  add column lead_time_nl text,
  add column lead_time_en text,
  add column lead_time_fr text,
  add column lead_time_de text;

-- 3. Nodig om bij een betaalde bestelling te weten van welk specifiek type
-- (bv. maat) de voorraad afgenomen moet worden -- voorheen stond enkel de
-- leesbare labeltekst (format), niet de echte veld-id.
alter table public.shop_order_items
  add column field_id uuid references public.shop_category_fields(id) on delete set null;

-- 4. Atomische aftrek bij een betaalde bestelling (voorkomt een race tussen
-- 2 gelijktijdige bestellingen t.o.v. een gewone read-then-write vanuit de
-- webhook). security definer: loopt als de tabel-eigenaar, dus service_role
-- heeft enkel EXECUTE nodig, geen rechtstreekse UPDATE-grant op de tabellen
-- zelf (zelfde patroon als next_shop_product_number() in 0011). Nooit onder
-- 0 -- wie meer verkoopt dan er nog is, ziet de voorraad gewoon op 0 blijven
-- staan. Er is in deze versie bewust geen harde blokkade bij het afrekenen
-- zelf: 0 voorraad toont enkel de productietijd, de klant kan nog bestellen.
create or replace function public.decrement_shop_stock(p_product_id uuid, p_field_id uuid, p_qty int)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_field_id is not null then
    update public.shop_product_field_prices
    set stock_qty = greatest(0, stock_qty - p_qty)
    where product_id = p_product_id and field_id = p_field_id and stock_qty is not null;
  else
    update public.shop_products
    set stock_qty = greatest(0, stock_qty - p_qty)
    where id = p_product_id and stock_qty is not null;
  end if;
end;
$$;

revoke all on function public.decrement_shop_stock(uuid, uuid, int) from public;
grant execute on function public.decrement_shop_stock(uuid, uuid, int) to service_role;

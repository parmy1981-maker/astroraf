-- AstroRaf.be — "Nog niet beschikbaar / PRE-ORDER" per artikel.
-- Run dit in de Supabase SQL-editor na 0030_donations.sql.
-- Aangevinkt bij "Artikel bewerken" toont de shop een label op het artikel.
-- De klant kan het dan gewoon al bestellen en betalen.
-- De eerste keer worden de T-shirts meteen aangevinkt. Nog eens uitvoeren
-- verandert niets meer aan de vinkjes.
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'shop_products' and column_name = 'preorder'
  ) then
    alter table public.shop_products add column preorder boolean not null default false;
    update public.shop_products p set preorder = true
    from public.shop_categories c
    where c.id = p.category_id
      and concat_ws(' ', p.title_nl, c.name_nl) ~* 't[- ]?shirt';
  end if;
end $$;

-- Laat de API de nieuwe kolom meteen kennen.
notify pgrst, 'reload schema';

-- AstroRaf.be — "Komt binnenkort" / pre-order per artikel.
-- Run dit in de Supabase SQL-editor na 0030_donations.sql.
-- Aangevinkt bij "Artikel bewerken" toont de shop een label op het artikel.
-- De klant kan het dan gewoon al bestellen en betalen.
-- Mag zonder probleem meer dan eens uitgevoerd worden.

alter table public.shop_products
  add column if not exists preorder boolean not null default false;

-- Laat de API de nieuwe kolom meteen kennen.
notify pgrst, 'reload schema';

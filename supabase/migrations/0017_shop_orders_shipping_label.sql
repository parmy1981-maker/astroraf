-- AstroRaf.be — toont de echte naam van de toeslag (bv. "Verzendkosten")
-- i.p.v. het generieke woord "Toeslagen" in de bevestigingsmails.
-- Run dit in de Supabase SQL-editor na 0016_shop_stock.sql.

alter table public.shop_orders
  add column shipping_label text;

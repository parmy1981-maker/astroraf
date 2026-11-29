-- De klantbevestigingsmail (webhook.js) moet in de taal van de klant kunnen
-- verzenden -- die taal was tot nu toe nergens opgeslagen bij de bestelling.
alter table public.shop_orders
  add column lang text not null default 'nl' check (lang in ('nl','en','fr','de'));

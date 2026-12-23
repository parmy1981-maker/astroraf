-- AstroRaf.be — bezoekersteller (unieke bezoekers), enkel zichtbaar voor editors.
-- Run dit in de Supabase SQL-editor na 0017_shop_product_number_seq_grant.sql.

-- 1. Eén rij per bezoeker per dag. visitor_key is een willekeurige, lokaal
-- gegenereerde id (localStorage van de bezoeker) -- geen IP, geen
-- persoonsgegevens. Dubbele bezoeken dezelfde dag tellen niet dubbel: de
-- client doet een upsert met "negeer bij conflict" op (visitor_key, day).
create table public.site_visits (
  visitor_key uuid not null,
  day date not null default current_date,
  first_seen_at timestamptz not null default now(),
  primary key (visitor_key, day)
);
alter table public.site_visits enable row level security;

-- Eender wie (ook niet-ingelogde bezoekers) mag enkel een eigen bezoek
-- loggen -- geen enkele SELECT-policy, dus niemand kan via de publieke
-- sleutel de ruwe rijen lezen (ook editors niet, die gebruiken hieronder
-- get_visitor_stats()).
create policy "anyone can log a visit"
  on public.site_visits for insert
  with check (true);

grant insert on public.site_visits to anon, authenticated;

-- 2. Geaggregeerde tellingen, enkel voor editors. security definer zodat de
-- functie de tabel mag lezen ondanks het ontbreken van een SELECT-policy;
-- geeft niets terug (0 rijen) als de aanroeper geen editor is.
create or replace function public.get_visitor_stats()
returns table (total_visitors bigint, visitors_today bigint)
language sql
security definer
set search_path = public
stable
as $$
  select
    (select count(distinct visitor_key) from public.site_visits) as total_visitors,
    (select count(*) from public.site_visits where day = current_date) as visitors_today
  where is_editor();
$$;
revoke all on function public.get_visitor_stats() from public;
grant execute on function public.get_visitor_stats() to anon, authenticated;

-- AstroRaf.be — bezoeken van beheerders/editors niet meetellen in de bezoekersteller.
-- Run dit in de Supabase SQL-editor (project fqjlfonsdazjwgwchvko) na 0021.
--
-- Zodra iemand met toegang inlogt, roept de site dit aan met de lokale,
-- willekeurige bezoeker-id van die browser (zie account-nav.js). Alle bezoeken
-- die daar vóór het inloggen al op gelogd waren, verdwijnen dan. De teller telt
-- gewoon de overblijvende rijen (zie 0018) en kan dus nooit negatief worden.
-- Doet niets voor wie geen editor is.
create or replace function public.forget_own_visits(p_visitor_key uuid)
returns void
language sql
security definer
set search_path = public
as $$
  delete from public.site_visits
  where visitor_key = p_visitor_key and public.is_editor();
$$;
revoke all on function public.forget_own_visits(uuid) from public, anon;
grant execute on function public.forget_own_visits(uuid) to authenticated;

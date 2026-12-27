-- AstroRaf.be — oude bezoekersteller opruimen (vervangen door site_stats, zie 0023).
-- Run dit pas NA de lancering van de versie met het statistiekenpaneel.
-- Verwijdert de bewaarde bezoekerscodes definitief, en daarmee ook het oude
-- totaal aantal bezoekers. Noteer dat getal eerst als je het wil bijhouden:
--   select count(distinct visitor_key) from public.site_visits;
drop function public.forget_own_visits(uuid);
drop function public.get_visitor_stats();
drop table public.site_visits;

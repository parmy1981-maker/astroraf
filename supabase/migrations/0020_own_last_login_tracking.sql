-- AstroRaf.be — gebruikersbeheer-paneel haalde tot nu toe de laatste-
-- logindatum op via Supabase's volledige auth-gebruikerslijst (gepagineerd
-- over ALLE auth-gebruikers, ook de anonieme sessies die elke like-bezoeker
-- aanmaakt). Dat groeit mee met elke unieke bezoeker die ooit een foto
-- liket, los van hoeveel échte editors/aanvragers er zijn -- op termijn
-- traag en fragiel (zie 2026-12-23). Nu houden we de laatste-login enkel
-- zelf bij, voor de paar rijen waar het paneel al naar kijkt.

alter table public.editors add column last_seen_at timestamptz;
alter table public.access_requests add column last_login_at timestamptz;

-- Enkel UPDATE, nooit INSERT: wie nog nooit editor was of nog nooit een
-- toegangsaanvraag indiende, krijgt hierdoor geen rij en blijft dus, zoals
-- vandaag al het geval is, onzichtbaar voor het gebruikersbeheer-paneel.
create or replace function public.touch_login()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := lower(coalesce(auth.jwt()->>'email', ''));
begin
  if v_email = '' then
    return;
  end if;
  update public.editors set last_seen_at = now() where lower(email) = v_email;
  update public.access_requests set last_login_at = now() where lower(email) = v_email;
end;
$$;
revoke all on function public.touch_login() from public;
grant execute on function public.touch_login() to anon, authenticated;

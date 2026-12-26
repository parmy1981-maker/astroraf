-- AstroRaf.be — e-mailadressen van bezoekers die een bericht willen bij nieuwe albums.
-- Run dit in de Supabase SQL-editor (project fqjlfonsdazjwgwchvko) na 0020.
--
-- Zelfde opzet als `access_requests`: RLS aan, geen policies, dus enkel
-- bereikbaar via de server (service role, zie api/newsletter.js) en via het
-- Supabase-dashboard -- nooit rechtstreeks vanuit de browser.
-- Wie zich uitschrijft, wordt echt verwijderd: elke rij in deze tabel is dus
-- een adres dat effectief gemaild mag worden.
create table public.newsletter_subscribers (
  email text primary key check (email = lower(email) and char_length(email) <= 254),
  lang text not null default 'nl' check (lang in ('nl', 'en', 'fr', 'de')),
  created_at timestamptz not null default now(),
  welcome_sent_at timestamptz,
  -- Hoort in de uitschrijflink van elke mail: /api/newsletter?token=<token>&lang=<lang>
  unsubscribe_token uuid not null unique default gen_random_uuid()
);
alter table public.newsletter_subscribers enable row level security;

revoke all on public.newsletter_subscribers from anon, authenticated;
grant select, insert, update, delete on public.newsletter_subscribers to service_role;

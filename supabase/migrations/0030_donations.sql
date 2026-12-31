-- AstroRaf.be — donaties: de raket die over de akker vliegt in de shop.
-- Run dit volledig in de Supabase SQL-editor na 0029, vóór de donaties live gaan.
-- Opnieuw uitvoeren kan geen kwaad.

-- 1. De donaties zelf. Net als shop_orders enkel bereikbaar via de server
-- (service role): RLS aan, geen policies, geen grants voor bezoekers.
create table if not exists public.shop_donations (
  id uuid primary key default gen_random_uuid(),
  amount_cents integer not null check (amount_cents between 100 and 100000),
  status text not null default 'open'
    check (status in ('open', 'pending', 'paid', 'failed', 'expired', 'canceled')),
  is_test boolean not null default false,
  mollie_payment_id text unique,
  paid_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.shop_donations enable row level security;
revoke all on public.shop_donations from anon, authenticated;
grant select, insert, update on public.shop_donations to service_role;

-- 2. Het doel (één rij): iedereen mag het lezen, wie de shop mag bewerken mag
-- het bedrag aanpassen. Toevoegen of verwijderen kan niemand.
create table if not exists public.donation_goal (
  id boolean primary key default true check (id),
  goal_cents integer not null default 15000 check (goal_cents between 1000 and 10000000)
);
insert into public.donation_goal (id) values (true) on conflict do nothing;
alter table public.donation_goal enable row level security;
revoke all on public.donation_goal from anon, authenticated;
grant select on public.donation_goal to anon, authenticated;
grant update (goal_cents) on public.donation_goal to authenticated;

drop policy if exists "donation_goal_read" on public.donation_goal;
create policy "donation_goal_read" on public.donation_goal for select using (true);
drop policy if exists "donation_goal_update" on public.donation_goal;
create policy "donation_goal_update" on public.donation_goal
  for update using (public.can_edit_shop()) with check (public.can_edit_shop());

-- 3. De stand voor de bezoeker: enkel het totaal en het doel. Testbetalingen
-- tellen niet mee.
create or replace function public.get_donation_progress()
returns jsonb
language sql
security definer
set search_path = public
stable
as $$
  select jsonb_build_object(
    'total_cents', (select coalesce(sum(amount_cents), 0) from shop_donations where status = 'paid' and not is_test),
    'goal_cents', (select goal_cents from donation_goal)
  );
$$;
revoke all on function public.get_donation_progress() from public;
grant execute on function public.get_donation_progress() to anon, authenticated;

-- Controle: dit moet {"goal_cents": 15000, "total_cents": 0} tonen.
select public.get_donation_progress() as stand;

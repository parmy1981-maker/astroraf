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

-- 4. De vooruitgang is definitief. Een betaalde donatie kan nooit gewist of
-- aangepast worden, ook niet per ongeluk in Supabase zelf. En zodra er één echte
-- donatie betaald is, ligt het doel vast: anders zou de raket kunnen terugvallen.
create or replace function public.protect_paid_donations()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'TRUNCATE' then
    raise exception 'Donaties kunnen niet gewist worden.';
  end if;
  if old.status = 'paid' and not old.is_test then
    if tg_op = 'DELETE' then
      raise exception 'Een betaalde donatie kan niet gewist worden.';
    end if;
    if (new.id, new.status, new.amount_cents, new.is_test) is distinct from (old.id, old.status, old.amount_cents, old.is_test) then
      raise exception 'Een betaalde donatie kan niet aangepast worden.';
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;
drop trigger if exists protect_paid_donations on public.shop_donations;
create trigger protect_paid_donations before update or delete on public.shop_donations
  for each row execute function public.protect_paid_donations();
drop trigger if exists protect_all_donations on public.shop_donations;
create trigger protect_all_donations before truncate on public.shop_donations
  for each statement execute function public.protect_paid_donations();

-- security definer: wie het doel aanpast, mag zelf de donaties niet lezen.
create or replace function public.lock_donation_goal()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.goal_cents <> old.goal_cents and exists (select 1 from shop_donations where status = 'paid' and not is_test) then
    raise exception 'Het doel ligt vast sinds de eerste donatie.';
  end if;
  return new;
end;
$$;
drop trigger if exists lock_donation_goal on public.donation_goal;
create trigger lock_donation_goal before update on public.donation_goal
  for each row execute function public.lock_donation_goal();

-- Controle: dit moet {"goal_cents": 15000, "total_cents": 0} tonen
-- (of een hoger totaal als er al donaties zijn).
select public.get_donation_progress() as stand;

-- AstroRaf.be — toegang opgesplitst: Album, Shop en Admin zijn 3 aparte rechten.
-- Run dit in de Supabase SQL-editor na 0027, en vóór de publicatie van v2.9.
-- Wie nu al toegang heeft, behoudt zowel Album als Shop.
alter table public.editors add column if not exists can_albums boolean not null default true;
alter table public.editors add column if not exists can_shop boolean not null default true;

-- is_editor() blijft bestaan en betekent voortaan "heeft minstens 1 recht".
create or replace function public.can_edit_albums()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.editors e
    where lower(e.email) = lower(coalesce(auth.jwt()->>'email', '')) and e.can_albums
  );
$$;
revoke all on function public.can_edit_albums() from public;
grant execute on function public.can_edit_albums() to anon, authenticated;

create or replace function public.can_edit_shop()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.editors e
    where lower(e.email) = lower(coalesce(auth.jwt()->>'email', '')) and e.can_shop
  );
$$;
revoke all on function public.can_edit_shop() from public;
grant execute on function public.can_edit_shop() to anon, authenticated;

-- Alle bestaande schrijfregels omzetten van is_editor() naar het juiste recht.
-- Foto's van albums en shop delen 1 opslagvak: die van de shop staan onder "shop/".
do $$
declare
  p record;
  v_check text;
  v_sql text;
begin
  for p in
    select * from pg_policies
    where (coalesce(qual, '') || coalesce(with_check, '')) like '%is_editor()%'
      and ((schemaname = 'public' and (tablename in ('albums', 'album_photos') or tablename like 'shop\_%'))
        or (schemaname = 'storage' and tablename = 'objects'))
  loop
    v_check := case
      when p.schemaname = 'storage' then
        '(case when name like ''shop/%'' then public.can_edit_shop() else public.can_edit_albums() end)'
      when p.tablename like 'shop\_%' then 'public.can_edit_shop()'
      else 'public.can_edit_albums()'
    end;
    v_sql := format('alter policy %I on %I.%I', p.policyname, p.schemaname, p.tablename);
    if p.qual is not null then
      v_sql := v_sql || ' using (' || regexp_replace(p.qual, '(public\.)?is_editor\(\)', v_check, 'g') || ')';
    end if;
    if p.with_check is not null then
      v_sql := v_sql || ' with check (' || regexp_replace(p.with_check, '(public\.)?is_editor\(\)', v_check, 'g') || ')';
    end if;
    execute v_sql;
  end loop;
end;
$$;

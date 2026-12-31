-- AstroRaf.be — blog: zelf verhalen toevoegen via het inloggen, met een eigen
-- recht "Blog" in het gebruikersbeheer.
-- Run dit volledig in de Supabase SQL-editor na 0028, vóór de blog live gaat.
-- Opnieuw uitvoeren kan geen kwaad: bestaande verhalen blijven ongewijzigd.

-- 1. Recht "Blog": staat aan voor wie nu admin is, uit voor alle anderen.
do $$
begin
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'editors' and column_name = 'can_blog') then
    alter table public.editors add column can_blog boolean not null default false;
    update public.editors set can_blog = true where role = 'admin';
  end if;
end;
$$;

create or replace function public.can_edit_blog()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.editors e
    where lower(e.email) = lower(coalesce(auth.jwt()->>'email', '')) and e.can_blog
  );
$$;
revoke all on function public.can_edit_blog() from public;
grant execute on function public.can_edit_blog() to anon, authenticated;

-- 2. De verhalen. Zonder datum = "Nu bezig" (bovenaan). `date_shown` bepaalt of
-- de volledige datum, enkel maand en jaar, of enkel het jaar getoond wordt.
-- `photos` = [{path, show, alt}], de eerste is de grote foto.
create table if not exists public.blog_posts (
  id uuid primary key default gen_random_uuid(),
  event_date date,
  date_shown text not null default 'day' check (date_shown in ('day', 'month', 'year')),
  title_nl text not null, title_en text, title_fr text, title_de text,
  intro_nl text not null, intro_en text, intro_fr text, intro_de text,
  more_nl text, more_en text, more_fr text, more_de text,
  photos jsonb not null default '[]'::jsonb check (jsonb_typeof(photos) = 'array'),
  album_id uuid references public.albums (id) on delete set null,
  published boolean not null default true,
  created_by text,
  created_at timestamptz not null default now()
);

alter table public.blog_posts enable row level security;
grant select on public.blog_posts to anon, authenticated;
grant insert, update, delete on public.blog_posts to authenticated;

drop policy if exists "blog_posts_read" on public.blog_posts;
create policy "blog_posts_read" on public.blog_posts
  for select using (published or public.can_edit_blog());
drop policy if exists "blog_posts_insert" on public.blog_posts;
create policy "blog_posts_insert" on public.blog_posts
  for insert with check (public.can_edit_blog());
drop policy if exists "blog_posts_update" on public.blog_posts;
create policy "blog_posts_update" on public.blog_posts
  for update using (public.can_edit_blog()) with check (public.can_edit_blog());
drop policy if exists "blog_posts_delete" on public.blog_posts;
create policy "blog_posts_delete" on public.blog_posts
  for delete using (public.can_edit_blog());

-- 3. Foto's van de blog staan in hetzelfde opslagvak, onder "blog/".
do $$
declare
  p record;
  v_new text := '(case when name like ''blog/%'' then public.can_edit_blog() else public.can_edit_albums() end)';
  v_sql text;
begin
  for p in
    select * from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and (coalesce(qual, '') || coalesce(with_check, '')) like '%can_edit_albums()%'
      and (coalesce(qual, '') || coalesce(with_check, '')) not like '%can_edit_blog()%'
  loop
    v_sql := format('alter policy %I on storage.objects', p.policyname);
    if p.qual is not null then
      v_sql := v_sql || ' using (' || regexp_replace(p.qual, '(public\.)?can_edit_albums\(\)', v_new, 'g') || ')';
    end if;
    if p.with_check is not null then
      v_sql := v_sql || ' with check (' || regexp_replace(p.with_check, '(public\.)?can_edit_albums\(\)', v_new, 'g') || ')';
    end if;
    execute v_sql;
  end loop;
end;
$$;

-- 4. De verhalen die al op de blogpagina stonden (enkel als er nog geen zijn).
insert into public.blog_posts (event_date, date_shown,
  title_nl, title_en, title_fr, title_de,
  intro_nl, intro_en, intro_fr, intro_de,
  more_nl, more_en, more_fr, more_de,
  photos, album_id)
select * from (values
  (null::date, 'day',
    'Een raketlanceerder zonder chemische stoffen',
    'A rocket launch system without chemicals',
    'Un lanceur de fusées sans produits chimiques',
    'Eine Startvorrichtung für Raketen ohne chemische Stoffe',
    'Waar ik nu mee bezig ben, is een raketlanceerder maken. Dat gaat best moeilijk, omdat ik het wil doen zonder chemische stoffen te gebruiken: ik wil het doen met middelpuntvliedende kracht. Ik hou jullie zeker op de hoogte van dit project.',
    'What I''m working on right now is building a launch system for rockets. That''s turning out to be quite hard, because I want to do it without using any chemicals: I want to do it using centrifugal force. I''ll definitely keep you posted on this project.',
    'En ce moment, je travaille sur un système pour lancer des fusées. C''est assez difficile, parce que je veux le faire sans utiliser de produits chimiques : je veux le faire avec la force centrifuge. Je vous tiendrai certainement au courant de ce projet.',
    'Gerade arbeite ich an einer Startvorrichtung für Raketen. Das ist ziemlich schwierig, weil ich es ohne chemische Stoffe machen möchte: Ich will es mit Fliehkraft machen. Ich halte euch auf jeden Fall über dieses Projekt auf dem Laufenden.',
    null, null, null, null,
    '[]'::jsonb,
    null::uuid),
  ('2026-08-28'::date, 'day',
    'En dan ook nog een maansverduistering',
    'And then a lunar eclipse too',
    'Et puis encore une éclipse lunaire',
    'Und dann auch noch eine Mondfinsternis',
    'Voor of na een zonsverduistering is er altijd een maansverduistering, zo''n twee weken ervandaan. We waren toch al zot aan het doen, dus deze deden we er ook nog bij. Om 3 uur ''s nachts opstaan, om dan alleen maar wolken te zien...',
    'Before or after a solar eclipse there is always a lunar eclipse, about two weeks apart. We were already on a crazy streak, so we added this one too. Getting up at 3 a.m., only to see nothing but clouds...',
    'Avant ou après une éclipse solaire, il y a toujours une éclipse lunaire, à environ deux semaines d''écart. Nous étions déjà lancés dans nos folies, alors nous avons ajouté celle-ci aussi. Se lever à 3 heures du matin, pour ne voir que des nuages...',
    'Vor oder nach einer Sonnenfinsternis gibt es immer eine Mondfinsternis, mit etwa zwei Wochen Abstand. Wir waren sowieso schon verrückt unterwegs, also haben wir diese auch noch mitgenommen. Um 3 Uhr nachts aufstehen, um dann nur Wolken zu sehen...',
    'Vandaar ook de foto hierboven, die je ook in de albums vindt: “Een glimp van geluk”. Zo noem ik hem omdat de maan lichtjes door de wolken te zien was.

Maar na twee uur wachten klaarden de wolken plots op, en hebben we toch nog een fantastische ochtend kunnen beleven met de maansverduistering.',
    'That explains the photo above, which you can also find in the albums: “A glimpse of luck”. I call it that because the moon was faintly visible through the clouds.

But after two hours of waiting the clouds suddenly cleared, and we still got to enjoy a fantastic morning with the lunar eclipse.',
    'D''où la photo ci-dessus, que vous trouverez aussi dans les albums : « Une lueur de chance ». Je l''appelle ainsi parce que la lune était légèrement visible à travers les nuages.

Mais après deux heures d''attente, les nuages se sont soudain dissipés, et nous avons quand même pu vivre une matinée fantastique avec l''éclipse lunaire.',
    'Daher auch das Foto oben, das ihr auch in den Alben findet: „Ein Hauch von Glück“. So nenne ich es, weil der Mond schwach durch die Wolken zu sehen war.

Aber nach zwei Stunden Warten rissen die Wolken plötzlich auf, und wir konnten doch noch einen fantastischen Morgen mit der Mondfinsternis erleben.',
    '[{"path":"local:foto''s/Maan_Wolken.jpg","alt":{"nl":"Een glimp van geluk: de maan schijnt lichtjes door de wolken","en":"A glimpse of luck: the moon shining faintly through the clouds","fr":"Une lueur de chance : la lune brille légèrement à travers les nuages","de":"Ein Hauch von Glück: Der Mond scheint schwach durch die Wolken"}},{"path":"local:foto''s/Blog_Maan_Telescoop.jpg","alt":{"nl":"Samen bij de telescoop, met de verduisterde maan in de lucht","en":"Together at the telescope, with the eclipsed moon in the sky","fr":"Ensemble près du télescope, avec la lune éclipsée dans le ciel","de":"Gemeinsam am Teleskop, mit dem verfinsterten Mond am Himmel"}},{"path":"local:foto''s/Blog_Maan_Camera.jpg","alt":{"nl":"De maansverduistering op het scherm van de camera","en":"The lunar eclipse on the camera screen","fr":"L''éclipse lunaire sur l''écran de l''appareil photo","de":"Die Mondfinsternis auf dem Kamerabildschirm"}}]'::jsonb,
    (select id from public.albums where slug = 'maansverduistering')),
  ('2026-08-15'::date, 'month',
    'AstroRaf krijgt zijn naam',
    'AstroRaf gets its name',
    'AstroRaf reçoit son nom',
    'AstroRaf bekommt seinen Namen',
    'Voor we van de camping vertrokken, zei mijn meter: “Een naam voor jou zou misschien AstroRaf kunnen zijn.” En zo is het ontstaan van AstroRaf begonnen.',
    'Before we left the campsite, my godmother said: “A name for you could maybe be AstroRaf.” And that''s how AstroRaf began.',
    'Avant de quitter le camping, ma marraine a dit : « Un nom pour toi pourrait peut-être être AstroRaf. » Et c''est ainsi qu''AstroRaf est né.',
    'Bevor wir vom Campingplatz losfuhren, sagte meine Patin: „Ein Name für dich könnte vielleicht AstroRaf sein.“ Und so nahm AstroRaf seinen Anfang.',
    null, null, null, null,
    '[{"path":"local:foto''s/Logo-Lang.jpg","show":"whole","alt":{"nl":"Logo van AstroRaf","en":"AstroRaf logo","fr":"Logo d''AstroRaf","de":"Logo von AstroRaf"}}]'::jsonb,
    null::uuid),
  ('2026-08-12'::date, 'day',
    'De totale zonsverduistering in Spanje',
    'The total solar eclipse in Spain',
    'L''éclipse solaire totale en Espagne',
    'Die totale Sonnenfinsternis in Spanien',
    'We stonden er al zes uur op voorhand, in de schroeiende hitte van 36 °C. Maar het was het waard: een prachtige ervaring, met telescoop en al. Een van de beste ervaringen ooit, misschien zelfs de beste.',
    'We were there six hours in advance, in the scorching heat of 36 °C. But it was worth it: a beautiful experience, telescope and all. One of the best experiences ever, maybe even the best.',
    'Nous étions sur place six heures à l''avance, dans une chaleur étouffante de 36 °C. Mais cela en valait la peine : une expérience magnifique, télescope compris. Une des meilleures expériences de ma vie, peut-être même la meilleure.',
    'Wir standen schon sechs Stunden vorher bereit, in der sengenden Hitze von 36 °C. Aber es war es wert: eine wunderschöne Erfahrung, mit Teleskop und allem. Eine der besten Erfahrungen überhaupt, vielleicht sogar die beste.',
    'De campinggroep, “De Bende”, is van België naar Spanje gereden. We hebben één dag voorbereid op de zonsverduistering.',
    'The camping group, “De Bende” (“The Bunch”), drove from Belgium to Spain. We spent one day preparing for the eclipse.',
    'Le groupe de camping, « La Bande », a fait la route de la Belgique jusqu''en Espagne. Nous avons préparé l''éclipse pendant une journée.',
    'Die Camping-Gruppe, „Die Bande“, ist von Belgien nach Spanien gefahren. Wir haben einen Tag lang die Sonnenfinsternis vorbereitet.',
    '[{"path":"local:foto''s/Eclips_Corona.jpg","alt":{"nl":"Corona tijdens de totale zonsverduistering","en":"Corona during the total solar eclipse","fr":"Couronne solaire pendant l''éclipse totale","de":"Korona während der totalen Sonnenfinsternis"}},{"path":"local:foto''s/We staan paraat.JPG","alt":{"nl":"De groep staat paraat voor de zonsverduistering","en":"The group ready and waiting for the solar eclipse","fr":"Le groupe prêt pour l''éclipse solaire","de":"Die Gruppe steht bereit für die Sonnenfinsternis"}},{"path":"local:foto''s/De bende.jpg","alt":{"nl":"De campinggroep, bijgenaamd De Bende","en":"The camping group, nicknamed The Bunch","fr":"Le groupe de camping, surnommé « La Bande »","de":"Die Camping-Gruppe, genannt „Die Bande“"}}]'::jsonb,
    (select id from public.albums where slug = 'zonsverduistering')),
  ('2025-03-29'::date, 'day',
    'De eerste zonsverduistering',
    'The first solar eclipse',
    'La première éclipse solaire',
    'Die erste Sonnenfinsternis',
    'Ik was op bezoek bij Astrolab om naar de gedeeltelijke zonsverduistering te kijken. Toen ik ze zag, was ik er meteen helemaal verliefd op. Vanaf dat moment wist ik dat ik ook die van volgend jaar wilde zien, die van 91% in België. Wat ik toen nog niet wist, is dat ik ze niet in België zou zien ;)',
    'I was visiting Astrolab to watch the partial solar eclipse. When I saw it, I fell completely in love with it straight away. From that moment on I knew I wanted to see next year''s too, the 91% one in Belgium. What I didn''t know yet was that I wouldn''t be seeing it in Belgium ;)',
    'J''étais en visite à l''Astrolab pour observer l''éclipse solaire partielle. Quand je l''ai vue, j''en suis tout de suite tombé complètement amoureux. Dès ce moment, j''ai su que je voulais aussi voir celle de l''année suivante, celle de 91 % en Belgique. Ce que je ne savais pas encore, c''est que je n''allais pas la voir en Belgique ;)',
    'Ich war zu Besuch im Astrolab, um mir die partielle Sonnenfinsternis anzusehen. Als ich sie sah, war ich sofort total verliebt. Von diesem Moment an wusste ich, dass ich auch die im nächsten Jahr sehen wollte, die mit 91 % in Belgien. Was ich damals noch nicht wusste: dass ich sie nicht in Belgien sehen würde ;)',
    null, null, null, null,
    '[{"path":"local:foto''s/Blog_Zon_2025.jpg","show":"top","alt":{"nl":"De gedeeltelijke zonsverduistering, geprojecteerd op een wit doek","en":"The partial solar eclipse, projected onto a white screen","fr":"L''éclipse solaire partielle, projetée sur un écran blanc","de":"Die partielle Sonnenfinsternis, auf eine weiße Leinwand projiziert"}}]'::jsonb,
    null::uuid),
  ('2023-01-01'::date, 'year',
    'Kennismaking met Astrolab IRIS',
    'Getting to know Astrolab IRIS',
    'Ma découverte d''Astrolab IRIS',
    'Kennenlernen von Astrolab IRIS',
    'Ik was nog heel jong, maar toch werd ik er meteen in meegenomen. In de jaren die volgden, leerde ik van alles bij over astronomie: van raketten tot fotografie.',
    'I was still very young, but I was drawn straight into it. Over the years that followed, I learned all kinds of things about astronomy: from rockets to photography.',
    'J''étais encore très jeune, mais on m''y a tout de suite intégré. Au fil des années suivantes, j''ai appris toutes sortes de choses sur l''astronomie : des fusées à la photographie.',
    'Ich war noch sehr jung, wurde aber sofort mit hineingenommen. In den folgenden Jahren habe ich alles Mögliche über Astronomie gelernt: von Raketen bis zur Fotografie.',
    null, null, null, null,
    '[]'::jsonb,
    null::uuid)
) as v
where not exists (select 1 from public.blog_posts);

-- 5. De telescoop (apart, zodat dit er ook bij komt als stap 4 al uitgevoerd was).
insert into public.blog_posts (event_date,
  title_nl, title_en, title_fr, title_de,
  intro_nl, intro_en, intro_fr, intro_de)
select '2025-07-26',
  'Een eigen telescoop', 'A telescope of my own', 'Mon propre télescope', 'Ein eigenes Teleskop',
  'Dit is de dag dat ik een telescoop kocht.',
  'This is the day I bought a telescope.',
  'C''est le jour où j''ai acheté un télescope.',
  'Das ist der Tag, an dem ich ein Teleskop gekauft habe.'
where not exists (select 1 from public.blog_posts where event_date = '2025-07-26');

-- Controle: dit moet 7 tonen (of meer, als er al verhalen bij kwamen).
select count(*) as aantal_verhalen from public.blog_posts;

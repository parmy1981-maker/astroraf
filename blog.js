// Blog: toont de verhalen uit de database op een tijdlijn. Wie het recht "Blog"
// heeft, kan ze hier ook toevoegen, bewerken en verwijderen.
document.addEventListener('DOMContentLoaded', async () => {
  const timeline = document.getElementById('blogTimeline');
  const STORAGE_BUCKET = 'album-photos';
  const LOCAL_PREFIX = 'local:'; // foto's die in het project zelf zitten
  const MAX_DIMENSION = 2000;
  const JPEG_QUALITY = 0.82;
  const LANGS = ['nl', 'en', 'fr', 'de'];
  const DATE_LOCALES = { nl: 'nl-BE', en: 'en-US', fr: 'fr-BE', de: 'de-DE' };
  const DATE_PARTS = {
    day: { day: 'numeric', month: 'long', year: 'numeric' },
    month: { month: 'long', year: 'numeric' },
    year: { year: 'numeric' },
  };
  const PENCIL_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-3-3L5.5 16.5 4 20Z"/><path d="M14 6.5 17.5 10"/></svg>';
  const TRASH_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2m2 0-.8 12.1a2 2 0 0 1-2 1.9H9.8a2 2 0 0 1-2-1.9L7 7"/></svg>';

  let posts = null; // null = laden mislukt, zie loadError
  let loadError = '';
  let canEdit = false;
  const openPosts = new Set();

  function currentLang() {
    return localStorage.getItem('astroraf-lang') || 'nl';
  }

  function t(key) {
    return (translations[currentLang()] || translations.nl)[key];
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function localized(row, field) {
    return row[`${field}_${currentLang()}`] || row[`${field}_nl`] || '';
  }

  function photoUrl(path) {
    if (path.startsWith(LOCAL_PREFIX)) return path.slice(LOCAL_PREFIX.length);
    return accountSupabase.storage.from(STORAGE_BUCKET).getPublicUrl(path).data.publicUrl;
  }

  // ---------- Tijdlijn ----------

  function dateText(post) {
    if (!post.event_date) return t('blog_ongoing');
    const text = new Intl.DateTimeFormat(DATE_LOCALES[currentLang()], { ...DATE_PARTS[post.date_shown], timeZone: 'UTC' })
      .format(new Date(`${post.event_date}T00:00:00Z`));
    return text.charAt(0).toUpperCase() + text.slice(1);
  }

  // Een lege regel in de tekst begint een nieuwe alinea.
  function paragraphs(text) {
    return text.split(/\n\s*\n/).map((part) => part.trim()).filter(Boolean).map((part) => el('p', '', part));
  }

  function buildPhoto(photo, post, className) {
    const img = el('img', className);
    img.loading = 'lazy';
    img.src = photoUrl(photo.path);
    img.alt = photo.alt?.[currentLang()] || photo.alt?.nl || localized(post, 'title');
    return img;
  }

  function buildMore(post, body) {
    const text = localized(post, 'more');
    const extraPhotos = post.photos.slice(1);
    if (!text && !extraPhotos.length && !post.albums) return;

    const more = el('div', 'blog-more');
    more.append(...paragraphs(text));
    if (extraPhotos.length) {
      const grid = el('div', 'blog-photos');
      grid.append(...extraPhotos.map((photo) => buildPhoto(photo, post)));
      more.append(grid);
    }
    if (post.albums) {
      const line = el('p');
      const link = el('a', '', `Album: ${localized(post.albums, 'name')} →`);
      link.href = `fotos.html#${post.albums.slug}`;
      line.append(link);
      more.append(line);
    }

    // De knop staat onder het verhaal: "Lees verder" wordt na het openklappen
    // "Lees minder".
    const button = el('button', 'blog-toggle');
    button.type = 'button';
    const showState = () => {
      const open = openPosts.has(post.id);
      more.hidden = !open;
      button.setAttribute('aria-expanded', String(open));
      button.textContent = t(open ? 'blog_read_less' : 'blog_read_more');
    };
    button.addEventListener('click', () => {
      const topBefore = button.getBoundingClientRect().top;
      const wasOpen = openPosts.delete(post.id);
      if (!wasOpen) openPosts.add(post.id);
      showState();
      // Bij het inklappen blijft de knop op dezelfde plaats op het scherm.
      if (wasOpen) window.scrollBy({ top: button.getBoundingClientRect().top - topBefore, behavior: 'instant' });
    });
    showState();
    body.append(more, button);
  }

  function buildIconButton(className, svg, label, onClick) {
    const button = el('button', `icon-btn ${className}`);
    button.type = 'button';
    button.title = label;
    button.setAttribute('aria-label', label);
    button.innerHTML = svg;
    button.addEventListener('click', onClick);
    return button;
  }

  function buildEntry(post) {
    const entry = el('li', 'blog-entry');
    const card = el('article', 'blog-card');
    const body = el('div', 'blog-body');

    if (post.photos.length) {
      const [cover] = post.photos;
      card.append(buildPhoto(cover, post, `blog-photo blog-photo-${cover.show || 'center'}`));
    }
    if (canEdit) {
      if (!post.published) body.append(el('p', 'blog-draft', 'Verborgen: enkel zichtbaar voor wie de blog mag bewerken'));
      const actions = el('div', 'blog-actions');
      actions.append(
        buildIconButton('blog-edit-btn', PENCIL_SVG, 'Verhaal bewerken', () => openPostModal(post)),
        buildIconButton('icon-btn-delete', TRASH_SVG, 'Verhaal verwijderen', () => deletePost(post)),
      );
      card.append(actions);
    }
    body.append(el('h3', 'blog-title', localized(post, 'title')), ...paragraphs(localized(post, 'intro')));
    buildMore(post, body);
    card.append(body);
    entry.append(el('p', 'blog-date', dateText(post)), card);
    return entry;
  }

  function render() {
    timeline.innerHTML = '';
    if (canEdit) {
      const addBtn = el('button', 'checkout-submit blog-add-btn', '+ Nieuw verhaal');
      addBtn.type = 'button';
      addBtn.addEventListener('click', () => openPostModal(null));
      timeline.append(addBtn);
    }
    if (!posts?.length) {
      timeline.append(el('p', 'album-search-empty', posts ? t('blog_empty') : `${t('blog_error')} (${loadError})`));
      return;
    }
    let shownYear;
    let list;
    posts.forEach((post) => {
      const year = post.event_date ? post.event_date.slice(0, 4) : null;
      if (year !== shownYear) {
        shownYear = year;
        const section = el('section', 'blog-year');
        if (year) section.append(el('h2', 'blog-year-title', year));
        list = el('ol', 'blog-list');
        section.append(list);
        timeline.append(section);
      }
      list.append(buildEntry(post));
    });
  }

  async function loadPosts() {
    const { data, error } = await accountSupabase
      .from('blog_posts')
      .select('*,albums(slug,name_nl,name_en,name_fr,name_de)')
      .order('event_date', { ascending: false, nullsFirst: true })
      .order('created_at', { ascending: false });
    if (error) throw error;
    posts = data;
  }

  async function checkCanEdit() {
    const { data: { session } } = await accountSupabase.auth.getSession();
    if (!session || session.user.is_anonymous || !session.user.email) return false;
    const { data, error } = await accountSupabase.rpc('can_edit_blog');
    if (error) console.error('AstroRaf: can_edit_blog mislukt', error);
    return Boolean(data);
  }

  // ---------- Beheer ----------

  async function compressImage(file) {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_DIMENSION / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('foto kan niet gelezen worden'))), 'image/jpeg', JPEG_QUALITY);
    });
  }

  // Foto's opruimen mag een geslaagde bewaring nooit doen mislukken.
  async function removeFiles(paths) {
    const uploaded = paths.filter((path) => !path.startsWith(LOCAL_PREFIX));
    if (!uploaded.length) return;
    const { error } = await accountSupabase.storage.from(STORAGE_BUCKET).remove(uploaded);
    if (error) console.error('AstroRaf: blogfoto\'s verwijderen mislukt', error);
  }

  async function deletePost(post) {
    if (!window.confirm(`Verhaal "${post.title_nl}" definitief verwijderen?`)) return;
    const { data, error } = await accountSupabase.from('blog_posts').delete().eq('id', post.id).select('id');
    if (error || !data.length) {
      window.alert(`Verwijderen mislukt: ${error?.message || 'geen toegang'}`);
      return;
    }
    await removeFiles(post.photos.map((photo) => photo.path));
    posts = posts.filter((other) => other !== post);
    render();
  }

  function buildField(label, input) {
    const field = el('label', 'form-field');
    field.append(el('span', '', label), input);
    return field;
  }

  function buildSelect(options, value) {
    const select = el('select');
    options.forEach(([key, label]) => select.append(new Option(label, key)));
    select.value = value;
    return select;
  }

  function openPostModal(post) {
    const modal = el('div', 'modal');
    const backdrop = el('div', 'modal-backdrop');
    const panel = el('div', 'modal-panel blog-form-panel');
    const closeBtn = el('button', 'modal-close', '×');
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', 'Sluiten');
    const form = el('form', 'checkout-form');
    let changed = false;
    let busy = false;

    const close = () => {
      if (busy) return;
      if (changed && !window.confirm('Je wijzigingen zijn nog niet opgeslagen. Toch sluiten?')) return;
      modal.remove();
    };
    backdrop.addEventListener('click', close);
    closeBtn.addEventListener('click', close);
    form.addEventListener('input', () => { changed = true; });

    // Datum
    const dateInput = el('input');
    dateInput.type = 'date';
    dateInput.value = post?.event_date || '';
    const dateSelect = buildSelect([
      ['day', 'Volledige datum (28 augustus 2026)'],
      ['month', 'Enkel maand en jaar (augustus 2026)'],
      ['year', 'Enkel het jaar (2026)'],
      ['none', 'Geen datum: "Nu bezig", bovenaan'],
    ], post && !post.event_date ? 'none' : post?.date_shown || 'day');
    const dateField = buildField('Datum', dateInput);
    const syncDate = () => {
      dateField.hidden = dateSelect.value === 'none';
      dateInput.required = !dateField.hidden;
    };
    dateSelect.addEventListener('change', syncDate);
    syncDate();

    // Teksten per taal
    const inputs = {};
    const buildTexts = (lang) => [
      ['title', 'Titel', 1, 120],
      ['intro', 'Tekst', 5, 3000],
      ['more', 'Vervolg achter "Lees verder" (mag leeg blijven)', 6, 20000],
    ].map(([name, label, rows, maxLength]) => {
      const input = el(rows === 1 ? 'input' : 'textarea');
      if (rows > 1) input.rows = rows;
      input.maxLength = maxLength;
      input.required = lang === 'nl' && name !== 'more';
      input.value = post?.[`${name}_${lang}`] || '';
      inputs[`${name}_${lang}`] = input;
      return buildField(lang === 'nl' ? label : `${label.replace(' (mag leeg blijven)', '')} (${lang.toUpperCase()})`, input);
    });
    const dutchFields = buildTexts('nl');
    const translationsBox = el('details', 'blog-translations');
    translationsBox.append(
      el('summary', '', 'Vertalingen (Engels, Frans, Duits)'),
      el('p', 'admin-status', 'Niet verplicht. Wat je leeg laat, ziet de bezoeker in het Nederlands.'),
      ...LANGS.slice(1).flatMap(buildTexts),
    );

    // Foto's: bestaande {path, alt, show} en nieuwe {file, preview}
    let photos = (post?.photos || []).map((photo) => ({ ...photo }));
    const photoList = el('div', 'blog-form-photos');
    const showSelect = buildSelect([
      ['center', 'Het midden'],
      ['top', 'Het bovenste deel'],
      ['bottom', 'Het onderste deel'],
      ['whole', 'De volledige foto'],
    ], photos[0]?.show || 'center');
    const showField = buildField('Wat tonen van de grote foto?', showSelect);
    const fileInput = el('input');
    fileInput.type = 'file';
    fileInput.accept = 'image/jpeg,image/png,image/webp';
    fileInput.multiple = true;

    const renderPhotos = () => {
      photoList.innerHTML = '';
      showField.hidden = !photos.length;
      photos.forEach((photo, i) => {
        const tile = el('div', 'blog-form-photo');
        const img = el('img');
        img.src = photo.preview || photoUrl(photo.path);
        img.alt = '';
        const buttons = el('div', 'blog-form-photo-buttons');
        const addButton = (text, label, disabled, onClick) => {
          const button = el('button', '', text);
          button.type = 'button';
          button.title = label;
          button.setAttribute('aria-label', label);
          button.disabled = disabled;
          button.addEventListener('click', () => { onClick(); changed = true; renderPhotos(); });
          buttons.append(button);
        };
        const move = (to) => photos.splice(to, 0, ...photos.splice(i, 1));
        addButton('←', 'Naar voor', i === 0, () => move(i - 1));
        addButton('→', 'Naar achter', i === photos.length - 1, () => move(i + 1));
        addButton('×', 'Foto weghalen', false, () => photos.splice(i, 1));
        tile.append(img, el('span', '', i === 0 ? 'Grote foto' : 'Bij "Lees verder"'), buttons);
        photoList.append(tile);
      });
    };
    fileInput.addEventListener('change', () => {
      photos.push(...[...fileInput.files].map((file) => ({ file, preview: URL.createObjectURL(file) })));
      fileInput.value = '';
      renderPhotos();
    });
    renderPhotos();

    // Album en zichtbaarheid
    const albumSelect = buildSelect([['', 'Geen']], '');
    accountSupabase.from('albums').select('id,name_nl').order('name_nl').then(({ data, error }) => {
      if (error) {
        console.error('AstroRaf: albums laden mislukt', error);
        // Zo blijft een bestaande link behouden bij het opslaan.
        if (post?.album_id) albumSelect.append(new Option(post.albums?.name_nl || 'Huidig album', post.album_id));
      } else {
        data.forEach((album) => albumSelect.append(new Option(album.name_nl, album.id)));
      }
      albumSelect.value = post?.album_id || '';
      submitBtn.disabled = false;
    });
    const visibleInput = el('input');
    visibleInput.type = 'checkbox';
    visibleInput.checked = post ? post.published : true;
    const visibleField = el('label', 'form-field shop-mandatory-field');
    visibleField.append(visibleInput, el('span', '', 'Zichtbaar voor bezoekers (uit = nog verborgen, om later af te werken)'));

    const submitBtn = el('button', 'checkout-submit', 'Opslaan');
    submitBtn.type = 'submit';
    submitBtn.disabled = true;
    const status = el('p', 'admin-status');
    status.setAttribute('role', 'status');

    form.append(
      buildField('Datum tonen als', dateSelect), dateField, ...dutchFields,
      buildField("Foto's toevoegen (niet verplicht)", fileInput), photoList, showField,
      buildField('Link naar een album', albumSelect), translationsBox, visibleField, submitBtn, status,
    );

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (busy) return;
      busy = true;
      submitBtn.disabled = true;
      const uploaded = [];
      try {
        const savedPhotos = [];
        for (const [i, photo] of photos.entries()) {
          let { path } = photo;
          if (photo.file) {
            status.textContent = `Foto ${i + 1}/${photos.length} opladen...`;
            path = `blog/${crypto.randomUUID()}.jpg`;
            const { error } = await accountSupabase.storage
              .from(STORAGE_BUCKET)
              .upload(path, await compressImage(photo.file), { contentType: 'image/jpeg' });
            if (error) throw error;
            uploaded.push(path);
          }
          savedPhotos.push({
            path,
            ...(photo.alt ? { alt: photo.alt } : {}),
            ...(i === 0 && showSelect.value !== 'center' ? { show: showSelect.value } : {}),
          });
        }

        status.textContent = 'Opslaan...';
        const noDate = dateSelect.value === 'none';
        const row = {
          event_date: noDate ? null : dateInput.value,
          date_shown: noDate ? 'day' : dateSelect.value,
          photos: savedPhotos,
          album_id: albumSelect.value || null,
          published: visibleInput.checked,
        };
        Object.entries(inputs).forEach(([key, input]) => { row[key] = input.value.trim() || null; });
        if (!row.title_nl || !row.intro_nl) throw new Error('vul een titel en een tekst in');

        const table = accountSupabase.from('blog_posts');
        let query;
        if (post) {
          query = table.update(row).eq('id', post.id);
        } else {
          const { data: { session } } = await accountSupabase.auth.getSession();
          query = table.insert({ ...row, created_by: session?.user?.email || null });
        }
        const { data, error } = await query.select('id');
        if (error) throw error;
        if (!data.length) throw new Error('geen toegang, of het verhaal bestaat niet meer');
      } catch (err) {
        console.error('AstroRaf: verhaal opslaan mislukt', err);
        await removeFiles(uploaded);
        status.textContent = `Niet opgeslagen: ${err.message || err}`;
        submitBtn.disabled = false;
        busy = false;
        return;
      }

      const kept = photos.map((photo) => photo.path);
      await removeFiles((post?.photos || []).map((photo) => photo.path).filter((path) => !kept.includes(path)));
      window.location.reload();
    });

    panel.append(closeBtn, el('h2', 'section-title', post ? 'Verhaal bewerken' : 'Nieuw verhaal'), form);
    modal.append(backdrop, panel);
    document.body.append(modal);
  }

  // ---------- Start ----------

  timeline.append(el('p', 'album-search-empty', t('blog_loading')));
  const [allowed] = await Promise.all([
    checkCanEdit(),
    loadPosts().catch((err) => {
      console.error('AstroRaf: blog laden mislukt', err);
      loadError = err.code || err.message || 'onbekend';
    }),
  ]);
  canEdit = window.astrorafCanEditHere(allowed);
  render();
  document.addEventListener('astroraf-lang-changed', render);
});

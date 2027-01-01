// Statistiekenpaneel voor admins. access-requests-panel.js kijkt na of iemand
// admin is en meldt dat met 'astroraf-admin-ready'; de database geeft de
// cijfers sowieso enkel aan admins.
(() => {
  const PERIODS = [[7, '7 dagen'], [30, '30 dagen'], [90, '90 dagen'], [null, 'Alles']];
  const nf = new Intl.NumberFormat('nl-BE');
  const DAY_MS = 86400000;

  let modal = null;
  let body = null;
  let days = 30;
  let onlyUnsold = false;
  let sortKey = 'views';
  let requestId = 0;

  // Maakt een HTML-element met een klasse en een tekst.
  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  // Datum als leesbare tekst.
  function dayLabel(iso, options) {
    return new Date(`${iso}T00:00:00Z`).toLocaleDateString('nl-BE', { timeZone: 'UTC', ...options });
  }

  // Maakt een vakje met een groot cijfer.
  function buildTile(label, value, note) {
    const tile = el('div', 'stats-tile');
    tile.append(el('span', 'stats-tile-label', label), el('strong', 'stats-tile-value', nf.format(value)));
    if (note) tile.append(el('span', 'stats-tile-note', note));
    return tile;
  }

  // Maakt een tabel met titels en rijen.
  function buildTable(headers, rows) {
    const wrap = el('div', 'stats-table-wrap');
    const table = el('table', 'stats-table');
    const headRow = el('tr');
    headers.forEach((h) => {
      const th = el('th');
      th.scope = 'col';
      if (typeof h === 'string') th.textContent = h;
      else th.append(h);
      headRow.append(th);
    });
    const thead = el('thead');
    thead.append(headRow);
    const tbody = el('tbody');
    rows.forEach((cells) => {
      const tr = el('tr');
      cells.forEach((c) => tr.append(el('td', '', typeof c === 'number' ? nf.format(c) : c)));
      tbody.append(tr);
    });
    table.append(thead, tbody);
    wrap.append(table);
    return wrap;
  }

  // Dagen zonder bezoek staan niet in de database: hier aanvullen met 0. Over
  // een lange periode wordt per maand opgeteld, anders zijn de balkjes te dun.
  function buildSeries(data) {
    if (!data.since) return [];
    const byDay = new Map(data.visits.map((v) => [v.day, v.total]));
    const end = Date.parse(data.today);
    const since = Date.parse(data.since);
    const start = days ? Math.max(since, end - (days - 1) * DAY_MS) : since;
    const list = [];
    for (let time = start; time <= end; time += DAY_MS) {
      const iso = new Date(time).toISOString().slice(0, 10);
      list.push({ key: iso, total: byDay.get(iso) || 0, label: dayLabel(iso, { weekday: 'short', day: 'numeric', month: 'short' }) });
    }
    if (list.length <= 92) return list;
    const months = new Map();
    list.forEach((d) => {
      const key = d.key.slice(0, 7);
      const month = months.get(key) || { key, total: 0, label: dayLabel(`${key}-01`, { month: 'long', year: 'numeric' }) };
      month.total += d.total;
      months.set(key, month);
    });
    return [...months.values()];
  }

  // Maakt de staafjesgrafiek van de bezoeken.
  function buildChart(series) {
    const wrap = el('div', 'stats-chart');
    const max = Math.max(...series.map((d) => d.total));
    // Tekst bij één staafje, bv. "3 mei: 12 bezoeken".
    const text = (d) => `${d.label}: ${nf.format(d.total)} ${d.total === 1 ? 'bezoek' : 'bezoeken'}`;
    const defaultText = max ? `Hoogste: ${text(series.find((d) => d.total === max))}` : 'Nog geen bezoeken geteld.';
    const readout = el('p', 'stats-chart-readout', defaultText);
    const plot = el('div', 'stats-chart-plot');
    plot.setAttribute('role', 'img');
    plot.setAttribute('aria-label', `Bezoeken per ${series[0].key.length === 7 ? 'maand' : 'dag'}. ${defaultText}`);
    series.forEach((d) => {
      const slot = el('div', 'stats-chart-slot');
      const bar = el('div', 'stats-chart-bar');
      // Via JS i.p.v. een style-attribuut: dat laatste blokkeert de CSP.
      bar.style.height = d.total ? `max(3px, ${(d.total / max) * 100}%)` : '0';
      slot.append(bar);
      slot.addEventListener('pointerenter', () => { readout.textContent = text(d); });
      plot.append(slot);
    });
    plot.addEventListener('pointerleave', () => { readout.textContent = defaultText; });
    const axis = el('div', 'stats-chart-axis');
    axis.append(el('span', '', series[0].label), el('span', '', series.length > 1 ? series[series.length - 1].label : ''));

    const details = el('details', 'stats-details');
    details.append(
      el('summary', '', 'Toon als tabel'),
      buildTable([series[0].key.length === 7 ? 'Maand' : 'Dag', 'Bezoeken'], series.slice().reverse().map((d) => [d.label, d.total])),
    );
    wrap.append(readout, plot, axis, details);
    return wrap;
  }

  // Maakt de tabel met artikels: bekeken, hartjes en verkocht.
  function buildProducts(products) {
    const section = el('div');
    const filterLabel = el('label', 'stats-filter');
    const checkbox = el('input');
    checkbox.type = 'checkbox';
    checkbox.checked = onlyUnsold;
    filterLabel.append(checkbox, el('span', '', 'Enkel artikels zonder verkoop'));
    const holder = el('div');

    // Tekent de tabel opnieuw na sorteren of filteren.
    function render() {
      const rows = products
        .filter((p) => !onlyUnsold || p.sold === 0)
        .sort((a, b) => b[sortKey] - a[sortKey] || b.views - a.views || a.title.localeCompare(b.title));
      if (!rows.length) {
        holder.replaceChildren(el('p', 'stats-empty', 'Geen artikels.'));
        return;
      }
      const headers = [['views', 'Bekeken'], ['likes', 'Hartjes'], ['sold', 'Verkocht']].map(([key, label]) => {
        const btn = el('button', `stats-sort${key === sortKey ? ' is-active' : ''}`, key === sortKey ? `${label} ↓` : label);
        btn.type = 'button';
        btn.title = `Sorteren op ${label.toLowerCase()}`;
        btn.addEventListener('click', () => { sortKey = key; render(); });
        return btn;
      });
      holder.replaceChildren(buildTable(['Artikel', ...headers], rows.map((p) => [`${p.title} (#${p.number})`, p.views, p.likes, p.sold])));
    }
    checkbox.addEventListener('change', () => { onlyUnsold = checkbox.checked; render(); });
    render();
    section.append(filterLabel, holder);
    return section;
  }

  // Webadres van een foto voor de kleine voorbeeldjes.
  function photoUrl(storagePath) {
    // Zelfde afspraak als in dynamic-albums.js: "local:" = bestand in de site zelf.
    if (storagePath.startsWith('local:')) return storagePath.slice('local:'.length);
    return accountSupabase.storage.from('album-photos').getPublicUrl(storagePath).data.publicUrl;
  }

  // Eén rij per album met de foto's eronder; aanklikken klapt ze in of uit.
  // De miniaturen zijn de volledige foto's, dus pas laden als ze in beeld komen.
  function buildAlbums(albums) {
    const wrap = buildTable(['Album', 'Bekeken', 'Hartjes'], []);
    const tbody = wrap.querySelector('tbody');
    albums.forEach((album) => {
      const photos = album.photos || [];
      const row = el('tr');
      const nameCell = el('td');
      const toggle = el('button', 'stats-album-toggle', `${album.title} (${photos.length} foto${photos.length === 1 ? '' : "'s"})`);
      toggle.type = 'button';
      toggle.setAttribute('aria-expanded', 'true');
      nameCell.append(toggle);
      row.append(nameCell, el('td', '', nf.format(album.views)), el('td', '', nf.format(album.likes || 0)));
      tbody.append(row);

      const photoRows = photos.map((photo) => {
        const photoRow = el('tr', 'stats-photo-row');
        const cell = el('td');
        const label = el('div', 'stats-photo');
        const img = el('img');
        img.loading = 'lazy';
        img.src = photoUrl(photo.path);
        img.alt = '';
        const caption = el('span', '', photo.title || 'Foto zonder titel');
        caption.title = photo.title || '';
        label.append(img, caption);
        cell.append(label);
        photoRow.append(cell, el('td', '', nf.format(photo.views)), el('td', '', nf.format(photo.likes)));
        return photoRow;
      });
      tbody.append(...photoRows);

      toggle.addEventListener('click', () => {
        const open = toggle.getAttribute('aria-expanded') !== 'true';
        toggle.setAttribute('aria-expanded', String(open));
        photoRows.forEach((photoRow) => { photoRow.hidden = !open; });
      });
    });
    return wrap;
  }

  // Tekent het hele paneel met de opgehaalde cijfers.
  function render(data) {
    // Telt één kolom op.
    const sum = (rows, key) => rows.reduce((total, r) => total + r[key], 0);
    const todayRow = data.visits.find((v) => v.day === data.today);
    const tiles = el('div', 'stats-tiles');
    tiles.append(
      buildTile('Bezoeken', sum(data.visits, 'total'), `${nf.format(todayRow ? todayRow.total : 0)} vandaag`),
      buildTile('Albums bekeken', sum(data.albums, 'views')),
      buildTile('Artikels bekeken', sum(data.products, 'views')),
      buildTile('Artikels verkocht', sum(data.products, 'sold')),
    );

    const nodes = [tiles];
    const series = buildSeries(data);
    nodes.push(el('h3', 'stats-heading', series.length && series[0].key.length === 7 ? 'Bezoeken per maand' : 'Bezoeken per dag'));
    nodes.push(series.length ? buildChart(series) : el('p', 'stats-empty', 'Nog geen bezoeken geteld.'));

    nodes.push(el('h3', 'stats-heading', 'Shopartikels'), buildProducts(data.products));

    nodes.push(el('h3', 'stats-heading', 'Albums'));
    if (data.albums.length) {
      nodes.push(buildAlbums(data.albums));
      nodes.push(el('p', 'stats-empty', "Klik op een album om de foto's in of uit te klappen. Hartjes van foto's zijn altijd het totaal, los van de gekozen periode."));
    } else {
      nodes.push(el('p', 'stats-empty', 'Nog geen albums.'));
    }

    nodes.push(el('h3', 'stats-heading', 'Reclame'));
    if (data.campaigns.length) nodes.push(buildTable(['Link', 'Bezoeken'], data.campaigns.map((c) => [`?via=${c.name}`, c.total])));
    nodes.push(el('p', 'stats-empty', 'Zet ?via=naam achter de link in je reclame, bv. astroraf.be/?via=facebook of astroraf.be/?via=flyer. Bezoekers komen gewoon op je website; jij ziet hier hoeveel bezoeken elke reclame opleverde.'));

    if (data.since) {
      nodes.push(el('p', 'stats-empty', `Bezoeken en weergaven worden geteld sinds ${dayLabel(data.since, { dateStyle: 'long' })}. Beheerders en editors tellen niet mee.`));
    }
    body.replaceChildren(...nodes);
  }

  // Haalt de cijfers op voor de gekozen periode.
  async function load() {
    requestId += 1;
    const current = requestId;
    if (!body.childElementCount) body.replaceChildren(el('p', 'stats-empty', 'Laden...'));
    const { data, error } = await accountSupabase.rpc('get_site_stats', { p_days: days });
    if (current !== requestId) return; // intussen een andere periode gekozen
    if (error || !data) {
      console.error('AstroRaf: statistieken laden mislukt', error);
      body.replaceChildren(el('p', 'stats-empty', 'Statistieken laden mislukt.'));
      return;
    }
    render(data);
  }

  // Sluit het paneel.
  function close() { modal.hidden = true; }

  // Maakt het venster met de knoppen voor de periode.
  function buildModal() {
    modal = el('div', 'modal');
    const backdrop = el('div', 'modal-backdrop');
    const panel = el('div', 'modal-panel stats-panel');
    const closeBtn = el('button', 'modal-close', '×');
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', 'Sluiten');
    backdrop.addEventListener('click', close);
    closeBtn.addEventListener('click', close);

    const periods = el('div', 'stats-periods');
    PERIODS.forEach(([value, label]) => {
      const btn = el('button', 'stats-period', label);
      btn.type = 'button';
      btn.setAttribute('aria-pressed', String(value === days));
      btn.addEventListener('click', () => {
        days = value;
        periods.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
        load();
      });
      periods.append(btn);
    });

    body = el('div', 'stats-body');
    panel.append(closeBtn, el('h2', '', 'Statistieken'), periods, body);
    modal.append(backdrop, panel);
    document.body.append(modal);
  }

  document.addEventListener('astroraf-admin-ready', () => {
    const usersIcon = document.getElementById('accessRequestsIcon');
    if (!usersIcon) return;
    const btn = el('button', 'account-admin-icon');
    btn.type = 'button';
    btn.id = 'statsIcon';
    btn.title = 'Statistieken';
    btn.setAttribute('aria-label', 'Statistieken');
    btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M4 20h16M7 20v-6M12 20V5M17 20v-9"/></svg>';
    btn.addEventListener('click', () => {
      if (!modal) buildModal();
      modal.hidden = false;
      load();
    });
    usersIcon.after(btn);
  }, { once: true });
})();

// "Lees verder" klapt de rest van het verhaal open; de knop staat eronder en
// wordt dan "Lees minder".
document.addEventListener('DOMContentLoaded', () => {
  // Een filmpje dat uit beeld verdwijnt, mag niet hoorbaar blijven doorspelen.
  function stopVideos(container) {
    container.querySelectorAll('iframe.blog-video[src*="autoplay=1"]').forEach((player) => {
      player.src = player.src.replace('autoplay=1', 'autoplay=0');
    });
  }

  document.querySelectorAll('.blog-toggle').forEach((button) => {
    const more = button.previousElementSibling;
    button.addEventListener('click', () => {
      const topBefore = button.getBoundingClientRect().top;
      const open = more.hidden;
      more.hidden = !open;
      button.setAttribute('aria-expanded', String(open));
      button.dataset.i18n = open ? 'blog_read_less' : 'blog_read_more';
      button.textContent = (translations[document.documentElement.lang] || translations.nl)[button.dataset.i18n];
      // Bij het inklappen blijft de knop op dezelfde plaats op het scherm, zodat
      // je niet plots ergens verder op de pagina staat.
      if (!open) stopVideos(more);
      if (!open) window.scrollBy({ top: button.getBoundingClientRect().top - topBefore, behavior: 'instant' });
    });
  });

  // Filmpjes van YouTube worden pas geladen na een klik, zodat YouTube niets te
  // weten komt van wie enkel leest. Zonder JavaScript is het een gewone link.
  document.querySelectorAll('.blog-video').forEach((link) => {
    link.addEventListener('click', (event) => {
      event.preventDefault();
      const player = document.createElement('iframe');
      player.className = 'blog-video';
      player.src = `https://www.youtube-nocookie.com/embed/${link.dataset.video}?autoplay=1&rel=0`;
      player.title = link.closest('.blog-entry').querySelector('.blog-title').textContent;
      player.allow = 'autoplay; fullscreen; encrypted-media; picture-in-picture';
      player.allowFullscreen = true;
      player.referrerPolicy = 'strict-origin-when-cross-origin';
      link.replaceWith(player);
      player.focus();
    });
  });

  // Kiezen op jaar en maand, telkens één of meer. De knoppen komen uit de
  // verhalen zelf, dus een nieuw verhaal komt er vanzelf bij en je kan nooit op
  // een lege pagina uitkomen. Niets gekozen = alles tonen.
  const yearRow = document.getElementById('blogYears');
  const monthRow = document.getElementById('blogMonths');
  const chosenYears = new Set();
  const chosenMonths = new Set();
  const sections = [...document.querySelectorAll('.blog-year')].map((section) => ({
    section,
    year: section.querySelector('.blog-year-title').textContent.trim(),
    entries: [...section.querySelectorAll('.blog-entry')].map((entry) => ({
      entry,
      month: entry.querySelector('time')?.getAttribute('datetime').split('-')[1] || '',
    })),
  }));

  function monthName(month) {
    const name = new Intl.DateTimeFormat(document.documentElement.lang, { month: 'long', timeZone: 'UTC' })
      .format(new Date(Date.UTC(2000, month - 1)));
    return name.charAt(0).toUpperCase() + name.slice(1);
  }

  function fillRow(row, chosen, options) {
    const focused = row.contains(document.activeElement) ? document.activeElement.dataset.value : null;
    const all = (translations[document.documentElement.lang] || translations.nl).blog_filter_all;
    const buttons = [['', all], ...options].map(([value, label]) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.value = value;
      button.textContent = label;
      button.setAttribute('aria-pressed', String(value ? chosen.has(value) : !chosen.size));
      button.addEventListener('click', () => {
        if (!value) chosen.clear();
        else if (!chosen.delete(value)) chosen.add(value);
        showSelection();
      });
      return button;
    });
    row.replaceChildren(row.firstElementChild, ...buttons);
    row.hidden = !options.length;
    // De knoppen zijn nieuw gemaakt: wie met het toetsenbord werkt, blijft op zijn plaats.
    if (focused !== null) buttons.find((button) => button.dataset.value === focused)?.focus();
  }

  function showSelection() {
    const inYear = sections.filter(({ year }) => !chosenYears.size || chosenYears.has(year));
    const months = [...new Set(inYear.flatMap(({ entries }) => entries.map(({ month }) => month)))].filter(Boolean).sort();
    chosenMonths.forEach((month) => { if (!months.includes(month)) chosenMonths.delete(month); });
    fillRow(yearRow, chosenYears, sections.map(({ year }) => [year, year]));
    fillRow(monthRow, chosenMonths, months.map((month) => [month, monthName(month)]));

    sections.forEach((item) => {
      item.entries.forEach(({ entry, month }) => {
        entry.hidden = Boolean(chosenMonths.size) && !chosenMonths.has(month);
      });
      item.section.hidden = !inYear.includes(item) || item.entries.every(({ entry }) => entry.hidden);
      item.entries.forEach(({ entry }) => { if (entry.hidden || item.section.hidden) stopVideos(entry); });
    });
  }

  document.addEventListener('astroraf-lang-changed', showSelection);
  showSelection();
});

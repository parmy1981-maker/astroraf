// "Lees verder" klapt de rest van het verhaal open; de knop staat eronder en
// wordt dan "Lees minder".
document.addEventListener('DOMContentLoaded', () => {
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
      if (!open) window.scrollBy({ top: button.getBoundingClientRect().top - topBefore, behavior: 'instant' });
    });
  });

  // Kiezen op jaar en maand. De keuzes komen uit de verhalen zelf, dus een nieuw
  // verhaal komt er vanzelf bij en je kan nooit op een lege pagina uitkomen.
  const yearSelect = document.getElementById('blogYear');
  const monthSelect = document.getElementById('blogMonth');
  const sections = [...document.querySelectorAll('.blog-year')].map((section) => ({
    section,
    year: section.querySelector('.blog-year-title').textContent.trim(),
    entries: [...section.querySelectorAll('.blog-entry')].map((entry) => ({
      entry,
      month: entry.querySelector('time')?.getAttribute('datetime').split('-')[1] || '',
    })),
  }));

  function fillSelect(select, allKey, options) {
    const { value } = select;
    const all = (translations[document.documentElement.lang] || translations.nl)[allKey];
    select.replaceChildren(new Option(all, ''), ...options.map(([key, label]) => new Option(label, key)));
    select.value = options.some(([key]) => key === value) ? value : '';
    select.disabled = !options.length;
  }

  function showSelection() {
    const formatter = new Intl.DateTimeFormat(document.documentElement.lang, { month: 'long', timeZone: 'UTC' });
    fillSelect(yearSelect, 'blog_all_years', sections.map(({ year }) => [year, year]));
    const inYear = sections.filter(({ year }) => !yearSelect.value || year === yearSelect.value);
    const months = [...new Set(inYear.flatMap(({ entries }) => entries.map(({ month }) => month)))].filter(Boolean).sort();
    fillSelect(monthSelect, 'blog_all_months', months.map((month) => {
      const name = formatter.format(new Date(Date.UTC(2000, month - 1)));
      return [month, name.charAt(0).toUpperCase() + name.slice(1)];
    }));

    sections.forEach((item) => {
      item.entries.forEach(({ entry, month }) => {
        entry.hidden = Boolean(monthSelect.value) && month !== monthSelect.value;
      });
      item.section.hidden = !inYear.includes(item) || item.entries.every(({ entry }) => entry.hidden);
    });
  }

  yearSelect.addEventListener('change', showSelection);
  monthSelect.addEventListener('change', showSelection);
  document.addEventListener('astroraf-lang-changed', showSelection);
  showSelection();
});

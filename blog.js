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
});

// Op een gsm kan niemand albums, de shop of de blog bewerken: op een klein scherm is per
// ongeluk een artikel of foto wissen te snel gebeurd. Tablets en computers wel.
// Staat vóór shop.js/dynamic-albums.js/blog.js, die window.astrorafCanEditHere gebruiken.
(() => {
  // De kortste kant telt, zodat een gsm ook gekanteld een gsm blijft.
  const isPhone = window.matchMedia('(pointer: coarse)').matches
    && Math.min(window.screen.width, window.screen.height) < 600;

  window.astrorafCanEditHere = (hasRight) => {
    if (!hasRight || !isPhone) return hasRight;
    if (!document.querySelector('.phone-readonly-note')) {
      const note = document.createElement('p');
      note.className = 'phone-readonly-note';
      note.textContent = 'Bewerken kan niet op een gsm. Gebruik hiervoor een computer of tablet.';
      document.querySelector('.gallery-page .hero-title').after(note);
    }
    return false;
  };
})();

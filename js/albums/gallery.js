// Albums en foto's bekijken: een album openen, een foto groot tonen, pijltjes,
// hartjes en zoeken. De albums zelf worden eerst gemaakt door dynamic-albums.js.
document.addEventListener('DOMContentLoaded', async () => {
  await (window.astrorafDynamicAlbumsReady || Promise.resolve());

  let likeCounts = await fetchLikeCounts();

  // Zet het juiste aantal hartjes bij een foto.
  function updateLikeCountDisplay(id) {
    const count = likeCounts[id] || 0;
    document.querySelectorAll(`[data-like="${id}"] .like-count`).forEach((span) => {
      span.textContent = String(count);
    });
  }

  document.querySelectorAll('[data-like]').forEach((el) => {
    updateLikeCountDisplay(el.dataset.like);
  });

  const albumView = document.getElementById('albumView');
  const albumDetails = document.querySelectorAll('[data-album-detail]');
  const lightbox = document.getElementById('lightbox');
  const lightboxImg = document.getElementById('lightboxImg');
  const lightboxClose = document.getElementById('lightboxClose');
  const lightboxLike = document.getElementById('lightboxLike');

  // Een album of foto openen is een eigen stap in de browsergeschiedenis, zodat
  // de terugknop (gsm!) eerst de foto en dan het album sluit i.p.v. de pagina te
  // verlaten. history.state: { album, photo, pushed, origin }
  //   pushed = zelf toegevoegde stap: sluiten is dus gewoon "terug"
  //   origin = via een fotolink van een andere pagina gekomen: sluiten gaat daarheen terug
  const findPhotoButton = (src) => Array.from(document.querySelectorAll('[data-lightbox-src]'))
    .find((btn) => btn.getAttribute('data-lightbox-src') === src);
  // Bestaat dit album op de pagina?
  const albumExists = (id) => Array.from(albumDetails).some((s) => s.getAttribute('data-album-detail') === id);
  // In welk album zit deze fotoknop?
  const albumOf = (btn) => btn.closest('[data-album-detail]')?.getAttribute('data-album-detail');

  // Zonder id: het overzicht van alle albums.
  function showAlbum(id) {
    if (!albumView) return;
    albumView.hidden = Boolean(id);
    albumDetails.forEach((section) => {
      section.hidden = section.getAttribute('data-album-detail') !== id;
    });
  }

  // Kleurt een hartje rood of niet.
  function setLikeUI(el, liked) {
    el.classList.toggle('is-liked', liked);
    el.setAttribute('aria-pressed', String(liked));
  }

  // Zet alle hartjes van één foto juist.
  function applyLikeState(id) {
    const liked = isLikedLocally(id);
    document.querySelectorAll('[data-like]').forEach((el) => {
      if (el.dataset.like === id) setLikeUI(el, liked);
    });
  }

  // Klik op een hartje: bewaren in de database en het aantal aanpassen.
  async function handleLikeClick(id) {
    const nowLiked = await toggleRemoteLike(id);
    if (nowLiked === null) return;
    likeCounts[id] = (likeCounts[id] || 0) + (nowLiked ? 1 : -1);
    updateLikeCountDisplay(id);
    applyLikeState(id);
  }

  document.querySelectorAll('.like-btn[data-like]').forEach((btn) => {
    applyLikeState(btn.dataset.like);
    btn.addEventListener('click', () => handleLikeClick(btn.dataset.like));
  });

  if (lightboxLike) {
    lightboxLike.addEventListener('click', () => {
      const id = lightboxLike.dataset.like;
      if (!id) return;
      handleLikeClick(id);
    });
  }

  if (albumView) {
    document.querySelectorAll('[data-open-album]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-open-album');
        showAlbum(id);
        history.pushState({ album: id, pushed: true }, '');
        window.astrorafRecordStat('album', id);
      });
    });

    document.querySelectorAll('[data-close-album]').forEach((btn) => {
      btn.addEventListener('click', () => {
        showAlbum(null);
        if (history.state?.pushed) history.back();
        else history.replaceState(null, '', window.location.pathname);
      });
    });
  }

  const albumSearch = document.getElementById('albumSearch');
  const albumGrid = document.getElementById('albumGrid');
  const albumSearchEmpty = document.getElementById('albumSearchEmpty');

  if (albumSearch && albumGrid) {
    const albumCards = albumGrid.querySelectorAll('.album-card');

    albumSearch.addEventListener('input', () => {
      const query = albumSearch.value.trim().toLowerCase();
      let visibleCount = 0;

      albumCards.forEach((card) => {
        const name = card.querySelector('.album-name');
        const copyright = card.querySelector('.album-card-copyright');
        const matches = !query
          || (name && name.textContent.toLowerCase().includes(query))
          || (copyright && copyright.textContent.toLowerCase().includes(query));
        card.hidden = !matches;
        if (matches) visibleCount += 1;
      });

      if (albumSearchEmpty) albumSearchEmpty.hidden = visibleCount > 0;
    });
  }

  let currentPhotoButtons = [];
  let currentPhotoIndex = -1;

  // Toont een foto groot, met bijschrift, hartje en pijltjes.
  function showPhoto(btn) {
    const grid = btn.closest('.photo-grid');
    currentPhotoButtons = grid ? Array.from(grid.querySelectorAll('[data-lightbox-src]')) : [btn];
    currentPhotoIndex = currentPhotoButtons.indexOf(btn);

    const src = btn.getAttribute('data-lightbox-src');
    const img = btn.querySelector('img');
    lightboxImg.src = src;
    lightboxImg.alt = img ? img.alt : '';
    lightbox.hidden = false;

    if (lightboxLike) {
      const tile = btn.closest('.photo-tile');
      const likeBtn = tile ? tile.querySelector('.like-btn[data-like]') : null;
      const id = likeBtn ? likeBtn.dataset.like : src.split('/').pop();
      lightboxLike.dataset.like = id;
      applyLikeState(id);
      updateLikeCountDisplay(id);
    }
  }

  // Verbergt de grote foto.
  function hidePhoto() {
    if (!lightbox || !lightboxImg) return;
    lightbox.hidden = true;
    lightboxImg.src = '';
  }

  // Telt dat de foto bekeken is (voor de statistieken).
  function recordPhoto(btn) {
    if (btn.dataset.photoId) window.astrorafRecordStat('photo', btn.dataset.photoId);
  }

  if (lightbox && lightboxImg) {
    // Opent een foto op volgnummer. Na de laatste komt weer de eerste.
    const openPhotoAt = (index) => {
      const total = currentPhotoButtons.length;
      if (!total) return;
      const btn = currentPhotoButtons[(index + total) % total];
      showPhoto(btn);
      recordPhoto(btn);
      // Doorbladeren is geen extra stap: "terug" sluit de foto, hoe ver je ook bladerde.
      const { album, pushed } = history.state || {};
      history.replaceState({ album, pushed, photo: btn.getAttribute('data-lightbox-src') }, '');
    };

    // Sluit de grote foto en zet de browsergeschiedenis mee terug.
    const closeLightbox = () => {
      hidePhoto();
      const { album, photo, pushed, origin } = history.state || {};
      if (!photo) return;
      if (pushed || origin) history.back();
      else history.replaceState({ album }, '');
    };

    document.querySelectorAll('[data-lightbox-src]').forEach((btn) => {
      btn.addEventListener('click', () => {
        showPhoto(btn);
        recordPhoto(btn);
        history.pushState({ album: albumOf(btn), photo: btn.getAttribute('data-lightbox-src'), pushed: true }, '');
      });
    });

    if (lightboxClose) lightboxClose.addEventListener('click', closeLightbox);

    lightbox.addEventListener('click', (e) => {
      if (e.target === lightbox) closeLightbox();
    });

    document.addEventListener('keydown', (e) => {
      if (lightbox.hidden) return;
      if (e.key === 'Escape') closeLightbox();
      if (e.key === 'ArrowRight') openPhotoAt(currentPhotoIndex + 1);
      if (e.key === 'ArrowLeft') openPhotoAt(currentPhotoIndex - 1);
    });
  }

  // Toont het album en de foto die bij een stap in de browsergeschiedenis horen.
  function showState(state) {
    const { album, photo } = state || {};
    showAlbum(albumExists(album) ? album : null);
    const btn = photo && lightbox && lightboxImg ? findPhotoButton(photo) : null;
    if (btn) showPhoto(btn);
    else hidePhoto();
  }

  window.addEventListener('popstate', (e) => showState(e.state));

  const rawHash = decodeURIComponent(window.location.hash.replace('#', ''));
  const [hashAlbum, hashPhoto] = rawHash.split(':');

  if (history.state?.album || history.state?.photo) {
    // Herladen, of teruggekomen van een andere pagina: verder waar men was.
    showState(history.state);
  } else if (albumView && albumExists(hashAlbum)) {
    const btn = hashPhoto && lightbox && document.querySelector(`[data-lightbox-src$="${hashPhoto}"]`);
    history.replaceState(btn
      ? { album: hashAlbum, photo: btn.getAttribute('data-lightbox-src'), origin: history.length > 1 }
      : { album: hashAlbum }, '');
    showState(history.state);
    window.astrorafRecordStat('album', hashAlbum);
    if (btn) recordPhoto(btn);
  }
});

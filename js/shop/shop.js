// De shop: artikels tonen en, voor wie dat mag, artikels en rubrieken beheren.
// Het mandje en het betalen staan in cart.js, de donaties in js/donaties/.
//
// Indeling van dit bestand:
//   1. Hulpjes                            6. Overzicht tonen
//   2. Hartjes                            7. Artikel bekijken
//   3. Prijslabel en taal                 8. Artikel toevoegen of bewerken
//   4. Gegevens ophalen                   9. Rubrieken en prijsvelden beheren
//   5. Bouwstenen voor beheervensters    10. Starten en filteren

// shop.html laadt, anders dan fotos.html (likes.js), geen enkel script dat
// een globale supabaseClient aanmaakt -- dus hier zelf aanmaken.
const supabaseClient = supabase.createClient(
  'https://fqjlfonsdazjwgwchvko.supabase.co',
  'sb_publishable_wBNO6y-u6E3ZV3_UOb1LMg_KnPPTdax'
);

(async () => {
  const shopSections = document.getElementById('shopSections');
  const shopEmpty = document.getElementById('shopEmpty');
  const shopDetail = document.getElementById('shopDetail');
  if (!shopSections || !shopDetail) return;

  const STORAGE_BUCKET = 'album-photos';
  const MAX_DIMENSION = 2000;
  const JPEG_QUALITY = 0.82;
  // Een rubriek met minder dan dit aantal producten krijgt geen eigen
  // sectie, maar wordt samen met andere "eenzame" producten getoond in de
  // gedeelde Specials-sectie (zie PENDING_CHANGES.md voor de achtergrond).
  const MIN_PRODUCTS_FOR_OWN_SECTION = 2;

  // Voorbeeld-doos schaalt altijd op de natuurlijke afmetingen van de foto
  // (zie sizePreviewToImage) -- geen apart per-formaat schaalsysteem meer
  // nodig nu elk prijsveld zijn eigen rij met aantal krijgt i.p.v. één keuze.
  const PREVIEW_MAX_WIDTH = 370;
  const PREVIEW_MAX_LONG_SIDE = 480;

  let categories = [];
  let productsByCategory = {};
  let preorderIds = new Set(); // artikels met het label "Nog niet beschikbaar"
  let preorderReady = false; // bestaat de kolom preorder al in de database?
  let currentProduct = null;
  let currentCategory = null;
  let currentImages = [];
  let currentImageIndex = 0;
  let categoryFieldsById = {};
  let isEditor = false;
  const langRefs = [];

  // ========== 1. Hulpjes ==========

  // De gekozen taal: nl, en, fr of de.
  function currentLang() {
    return localStorage.getItem('astroraf-lang') || 'nl';
  }

  // Zoekt een tekst op in de gekozen taal (zie js/algemeen/i18n.js).
  function t(key) {
    const dict = (typeof translations !== 'undefined' && translations[currentLang()]) || {};
    return dict[key] || '';
  }

  // Naam van de rubriek in de gekozen taal.
  function categoryName(category) {
    return category['name_' + currentLang()] || category.name_nl;
  }

  // Productietijd van de rubriek (bv. "3 weken"), getoond i.p.v. de groene
  // voorraad-badge zodra een type/artikel op 0 staat. Leeg/niet ingesteld
  // (door de editor) = geen melding.
  function categoryLeadTime(category) {
    return (category && (category['lead_time_' + currentLang()] || category.lead_time_nl)) || '';
  }

  // Titel van het artikel in de gekozen taal.
  function productTitle(product, category) {
    return product['title_' + currentLang()] || product.title_nl || categoryName(category);
  }

  // Beschrijving van het artikel in de gekozen taal.
  function productDescription(product) {
    return product['description_' + currentLang()] || product.description_nl || '';
  }

  // Webadres van een artikelfoto.
  function mockupUrl(storagePath) {
    const { data } = supabaseClient.storage.from(STORAGE_BUCKET).getPublicUrl(storagePath);
    return data.publicUrl;
  }

  // Alle foto's van een artikel, in de juiste volgorde.
  function productImageUrls(product) {
    return (product.shop_product_images || [])
      .slice()
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((img) => mockupUrl(img.storage_path));
  }

  // Bedrag in cent als tekst, bv. 1250 wordt €12,50.
  function formatEuro(cents) {
    return `€${(cents / 100).toFixed(2).replace('.', ',')}`;
  }

  // Prijsvelden in de admin-UI laten de editor een normaal euro-bedrag met
  // 2 decimalen intikken (komma of punt, beide toegestaan) i.p.v. zelf te
  // moeten rekenen in centen -- hier wordt dat omgezet naar/van centen.
  function eurosToCents(value) {
    const parsed = parseFloat(String(value).trim().replace(',', '.'));
    return Number.isFinite(parsed) ? Math.max(0, Math.round(parsed * 100)) : 0;
  }

  // Bedrag in cent zoals het in een invulveld hoort, bv. 12,50.
  function centsToEuroInputValue(cents) {
    return ((cents || 0) / 100).toFixed(2).replace('.', ',');
  }

  // Voorraad-steller voor het admin-bewerkvenster: leeg = niet bijgehouden
  // (geen badge/gedragswijziging op de publieke shoppagina, het bestaande
  // gedrag voor artikelen waar niemand ooit een voorraad voor instelde);
  // een getal (ook 0) = effectief bijgehouden. "niet bijhouden" zet het
  // terug leeg zodra er toch een getal staat.
  function buildStockStepper(initialValue) {
    const wrapper = document.createElement('div');
    wrapper.className = 'shop-stock-stepper';

    const label = document.createElement('span');
    label.className = 'shop-stock-stepper-label';
    label.textContent = 'Voorraad';
    wrapper.appendChild(label);

    const stepper = document.createElement('div');
    stepper.className = 'qty-stepper';
    const decBtn = document.createElement('button');
    decBtn.type = 'button';
    decBtn.className = 'qty-btn';
    decBtn.setAttribute('aria-label', '-');
    decBtn.textContent = '−';
    const numInput = document.createElement('input');
    numInput.type = 'number';
    numInput.className = 'qty-input';
    numInput.min = 0;
    numInput.inputMode = 'numeric';
    numInput.placeholder = '—';
    numInput.value = initialValue === null || initialValue === undefined ? '' : String(initialValue);
    const incBtn = document.createElement('button');
    incBtn.type = 'button';
    incBtn.className = 'qty-btn';
    incBtn.setAttribute('aria-label', '+');
    incBtn.textContent = '+';
    stepper.append(decBtn, numInput, incBtn);
    wrapper.appendChild(stepper);

    const clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.className = 'back-link shop-stock-clear-btn';
    clearBtn.textContent = 'niet bijhouden';
    wrapper.appendChild(clearBtn);

    // Het ingevulde aantal; leeg betekent onbeperkte voorraad.
    function currentValue() {
      return numInput.value === '' ? null : Math.max(0, parseInt(numInput.value, 10) || 0);
    }

    // Toont het wisknopje enkel als er iets ingevuld is.
    function syncClearVisibility() {
      clearBtn.hidden = numInput.value === '';
    }
    syncClearVisibility();

    decBtn.addEventListener('click', () => {
      const v = currentValue();
      numInput.value = v === null ? 0 : Math.max(0, v - 1);
      syncClearVisibility();
    });
    incBtn.addEventListener('click', () => {
      const v = currentValue();
      numInput.value = v === null ? 1 : v + 1;
      syncClearVisibility();
    });
    numInput.addEventListener('input', syncClearVisibility);
    clearBtn.addEventListener('click', () => { numInput.value = ''; syncClearVisibility(); });

    return { wrapper, getValue: currentValue };
  }

  // De prijsvelden van een rubriek, bv. A4 en A3.
  function categoryVariantFields(category) {
    return category ? (categoryFieldsById[category.id] || []).filter((f) => f.field_type === 'variant') : [];
  }

  // De toeslagen van een rubriek, bv. verzending.
  function categorySurchargeFields(category) {
    return category ? (categoryFieldsById[category.id] || []).filter((f) => f.field_type === 'surcharge') : [];
  }

  // Enkel velden waarvoor dit artikel al een eigen prijsrij heeft -- een
  // rubriekveld dat de editor nog niet voor dit specifieke artikel heeft
  // ingevuld telt nergens mee als "€0", anders toont de winkel een
  // misleidende nulprijs voor iets dat gewoon nog niet ingesteld is.
  function configuredFieldPrices(product, category) {
    const fields = categoryVariantFields(category);
    return fields
      .map((field) => ({ field, row: (product.shop_product_field_prices || []).find((r) => r.field_id === field.id) }))
      .filter(({ row }) => row);
  }

  // ---------- Hartjes op artikelen (zelfde principe als likes.js bij foto's) ----------

  const LOCAL_LIKES_KEY = 'astroraf-shop-likes';
  let likeCounts = {};

  // ========== 2. Hartjes ==========

  // Welke artikels gaf deze bezoeker een hartje? (bewaard in de browser)
  function likedProductIds() {
    try {
      const likes = JSON.parse(localStorage.getItem(LOCAL_LIKES_KEY) || '[]');
      return Array.isArray(likes) ? likes : [];
    } catch (e) {
      return [];
    }
  }

  // Haalt het aantal hartjes van alle artikels op.
  async function loadLikeCounts() {
    const { data, error } = await supabaseClient.rpc('get_shop_like_counts');
    if (error) { console.error('AstroRaf: hartjes opvragen mislukt', error); return; }
    likeCounts = {};
    (data || []).forEach((row) => { likeCounts[row.product_id] = row.like_count; });
  }

  // Zet alle hartjes van één artikel juist.
  function refreshLikeButtons(productId) {
    const liked = likedProductIds().includes(productId);
    document.querySelectorAll(`[data-product-like="${productId}"]`).forEach((btn) => {
      btn.classList.toggle('is-liked', liked);
      btn.setAttribute('aria-pressed', String(liked));
      btn.querySelector('.like-count').textContent = String(likeCounts[productId] || 0);
    });
  }

  // Geeft een hartje of neemt het terug.
  async function toggleProductLike(productId) {
    let { data: { session } } = await supabaseClient.auth.getSession();
    if (!session) {
      const { data, error } = await supabaseClient.auth.signInAnonymously();
      if (error) { console.error('AstroRaf: anonieme sessie mislukt', error); return; }
      session = data.session;
    }

    const likes = likedProductIds();
    const wasLiked = likes.includes(productId);
    const { error } = wasLiked
      ? await supabaseClient.from('shop_product_likes').delete().eq('product_id', productId).eq('visitor_id', session.user.id)
      : await supabaseClient.from('shop_product_likes').insert({ product_id: productId, visitor_id: session.user.id });
    // 23505 = stond al in de database (bv. lokale opslag gewist): gewoon als "geliket" tonen.
    if (error && error.code !== '23505') { console.error('AstroRaf: hartje bewaren mislukt', error); return; }

    localStorage.setItem(LOCAL_LIKES_KEY, JSON.stringify(wasLiked ? likes.filter((id) => id !== productId) : [...likes, productId]));
    await loadLikeCounts();
    refreshLikeButtons(productId);
  }

  // Maakt de hartjesknop van een artikel.
  function buildLikeButton(productId) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'like-btn';
    btn.setAttribute('data-product-like', productId);
    btn.setAttribute('aria-label', 'Like');
    btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 20.5s-7.5-4.6-9.8-9.1C.6 8.1 2 4.8 5.2 4.1c2-.4 3.9.5 5 2.1a5.6 5.6 0 0 1 1.8-2c2.8-1.9 6.4-.6 7.6 2.4 1.6 3.9-1.1 8.5-7.6 13.9z"/></svg><span class="like-count">0</span>';
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      await toggleProductLike(productId);
      btn.disabled = false;
    });
    return btn;
  }

  // ========== 3. Prijslabel en taal ==========

  // Prijs onder een artikel in het overzicht, bv. "vanaf €12,50".
  function tilePriceLabel(product, category) {
    const configured = configuredFieldPrices(product, category);
    if (categoryVariantFields(category).length) {
      if (!configured.length) return '';
      const cheapest = Math.min(...configured.map(({ row }) => row.price_cents));
      return `${t('shop_price_from')} ${formatEuro(cheapest)}`;
    }
    return formatEuro(product.price_cents ?? 0);
  }

  // Onthoudt een tekst op de pagina, zodat die mee verandert als de bezoeker van taal wisselt.
  function registerLangRef(el, attr, compute) {
    langRefs.push({ el, attr, compute });
    el[attr === 'text' ? 'textContent' : attr] = compute();
  }

  // Past alle onthouden teksten aan de gekozen taal aan.
  function applyLanguage() {
    langRefs.forEach((ref) => {
      const value = ref.compute();
      if (ref.attr === 'text') ref.el.textContent = value;
      else ref.el[ref.attr] = value;
    });
    refreshDetailLanguage();
  }

  // ========== 4. Gegevens ophalen ==========

  // Haalt op welke artikels in pre-order staan. Apart van de rest, zodat de
  // shop gewoon blijft werken als SQL 31 nog niet uitgevoerd is (dan staan
  // alle T-shirts in pre-order, zie loadData).
  async function loadPreorders() {
    const { data, error } = await supabaseClient.from('shop_products').select('id').eq('preorder', true);
    preorderReady = !error;
    preorderIds = new Set((data || []).map((row) => row.id));
  }

  // Haalt rubrieken, prijsvelden en artikels op uit de database.
  async function loadData() {
    const { data: catRows, error: catError } = await supabaseClient
      .from('shop_categories')
      .select('id,slug,name_nl,name_en,name_fr,name_de,sort_order,lead_time_nl,lead_time_en,lead_time_fr,lead_time_de')
      .order('sort_order', { ascending: true });
    if (catError) throw catError;
    categories = catRows || [];

    productsByCategory = {};
    categoryFieldsById = {};
    if (!categories.length) return;

    const [{ data: prodRows, error: prodError }, { data: fieldRows, error: fieldError }] = await Promise.all([
      supabaseClient
        .from('shop_products')
        .select(
          'id,category_id,album_photo_id,sort_order,title_nl,title_en,title_fr,title_de,' +
          'description_nl,description_en,description_fr,description_de,price_cents,stock_qty,product_number,active,' +
          'shop_product_images(id,storage_path,sort_order),shop_product_field_prices(field_id,price_cents,stock_qty)'
        )
        .eq('active', true)
        .order('sort_order', { ascending: true }),
      supabaseClient
        .from('shop_category_fields')
        .select('id,category_id,field_type,label,price_cents,mandatory,sort_order')
        .order('sort_order', { ascending: true }),
      loadPreorders(),
    ]);
    if (prodError) throw prodError;
    if (fieldError) throw fieldError;

    (prodRows || []).forEach((product) => {
      if (!productsByCategory[product.category_id]) productsByCategory[product.category_id] = [];
      productsByCategory[product.category_id].push(product);
      // Zonder SQL 31 is er nog geen vinkje: herken de T-shirts aan hun naam.
      const category = categories.find((c) => c.id === product.category_id);
      if (!preorderReady && /t[- ]?shirt/i.test(`${product.title_nl} ${category?.name_nl}`)) preorderIds.add(product.id);
    });

    (fieldRows || []).forEach((field) => {
      if (!categoryFieldsById[field.category_id]) categoryFieldsById[field.category_id] = [];
      categoryFieldsById[field.category_id].push(field);
    });
  }

  // Mag de ingelogde persoon de shop bewerken?
  async function checkIsEditor() {
    try {
      const { data: { session } } = await supabaseClient.auth.getSession();
      if (!session || session.user.is_anonymous || !session.user.email) return false;
      const { data, error } = await supabaseClient.rpc('can_edit_shop');
      if (error) throw error;
      return Boolean(data);
    } catch (e) {
      console.error('AstroRaf: can_edit_shop check failed', e);
      return false;
    }
  }

  // ---------- Kleine helpers, hergebruikt (niet gedeeld -- elk bestand
  // in dit project herhaalt zijn eigen kopie, zie dynamic-albums.js) ----------

  // ========== 5. Bouwstenen voor beheervensters ==========

  // Maakt een leeg venster met een titel en een sluitknop.
  function buildModal(titleText) {
    const modal = document.createElement('div');
    modal.className = 'modal';

    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';

    const panel = document.createElement('div');
    panel.className = 'modal-panel';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'modal-close';
    closeBtn.setAttribute('aria-label', 'Close');
    closeBtn.textContent = '×';

    const heading = document.createElement('h2');
    heading.className = 'section-title';
    heading.textContent = titleText;

    panel.appendChild(closeBtn);
    panel.appendChild(heading);
    modal.appendChild(backdrop);
    modal.appendChild(panel);

    // Sluit het venster.
    function close() { modal.remove(); }
    backdrop.addEventListener('click', close);
    closeBtn.addEventListener('click', close);

    document.body.appendChild(modal);
    return { panel, close };
  }

  // Maakt van een naam een kort stukje voor het webadres, bv. "Mooie Mok" wordt mooie-mok.
  function slugify(name) {
    const base = (name || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/\p{Mark}/gu, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    const suffix = Math.random().toString(36).slice(2, 8);
    return `${base || 'artikel'}-${suffix}`;
  }

  // Verkleint een foto voor het uploaden, zodat de site snel blijft.
  async function compressImage(file) {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_DIMENSION / Math.max(bitmap.width, bitmap.height));
    const width = Math.round(bitmap.width * scale);
    const height = Math.round(bitmap.height * scale);

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    canvas.getContext('2d').drawImage(bitmap, 0, 0, width, height);

    return new Promise((resolve) => {
      canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY);
    });
  }

  // Maakt een ronde knop met een tekening, zoals wissen of bewerken.
  function makeIconButton(extraClass, svgContent, label, onClick) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `icon-btn ${extraClass}`;
    btn.setAttribute('aria-label', label);
    btn.innerHTML = svgContent;
    btn.addEventListener('click', onClick);
    return btn;
  }

  // Tekening van het vuilbakje.
  function trashSvg() {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2m2 0-.8 12.1a2 2 0 0 1-2 1.9H9.8a2 2 0 0 1-2-1.9L7 7"/></svg>';
  }

  // ========== 6. Overzicht tonen ==========

  // Maakt het vakje van één artikel in het overzicht.
  function buildProductTile(product, category, categoryTag) {
    const images = productImageUrls(product);

    const item = document.createElement('div');
    item.className = 'photo-grid-item';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'shop-product-cover photo-open';

    if (images.length) {
      const img = document.createElement('img');
      img.src = images[0];
      registerLangRef(img, 'alt', () => productTitle(product, category));
      btn.appendChild(img);

      if (images.length > 1) {
        btn.addEventListener('mouseenter', () => { img.src = images[1]; });
        btn.addEventListener('mouseleave', () => { img.src = images[0]; });
      }
      btn.addEventListener('click', () => {
        openProductDetail(product, category, images);
        history.pushState({ product: product.id, pushed: true }, '');
        window.astrorafRecordStat('product', product.id);
      });
    } else {
      // Enkel editors krijgen deze tegel te zien (zie visibleProducts).
      const noPhoto = document.createElement('span');
      noPhoto.className = 'shop-product-no-photo';
      noPhoto.textContent = 'Geen foto — niet zichtbaar voor bezoekers. Klik om te bewerken.';
      btn.appendChild(noPhoto);
      btn.addEventListener('click', () => openShopProductModal(product, category));
    }

    const label = document.createElement('span');
    label.className = 'shop-product-label';
    registerLangRef(label, 'text', () => productTitle(product, category));

    const price = document.createElement('span');
    price.className = 'shop-product-price';
    registerLangRef(price, 'text', () => tilePriceLabel(product, category));

    const media = document.createElement('div');
    media.className = 'photo-media';
    media.appendChild(btn);
    if (images.length) media.appendChild(buildLikeButton(product.id));
    if (preorderIds.has(product.id)) {
      const badge = document.createElement('span');
      badge.className = 'shop-preorder-badge';
      registerLangRef(badge, 'text', () => t('shop_preorder_badge'));
      media.appendChild(badge);
    }

    item.appendChild(media);
    item.appendChild(label);
    item.appendChild(price);

    if (isEditor) {
      const number = document.createElement('span');
      number.className = 'shop-product-number';
      number.textContent = `#${product.product_number}`;
      item.appendChild(number);
    }

    if (categoryTag) {
      const tag = document.createElement('span');
      tag.className = 'shop-product-category-tag';
      registerLangRef(tag, 'text', () => categoryName(category));
      item.appendChild(tag);
    }

    return item;
  }

  // Maakt een rubriek met een titel en haar artikels.
  function buildSection(titleCompute, products, categoryTag) {
    const section = document.createElement('div');
    section.className = 'shop-section';

    const title = document.createElement('h2');
    title.className = 'section-title';
    registerLangRef(title, 'text', titleCompute);
    section.appendChild(title);

    const grid = document.createElement('div');
    grid.className = 'shop-grid';
    products.forEach(({ product, category }) => {
      grid.appendChild(buildProductTile(product, category, categoryTag));
    });
    section.appendChild(grid);

    shopSections.appendChild(section);
    products.forEach(({ product }) => refreshLikeButtons(product.id));
  }

  // Heeft het artikel minstens één foto?
  function hasPhoto(product) {
    return (product.shop_product_images || []).length > 0;
  }

  // Een artikel zonder foto is onzichtbaar voor bezoekers, maar een editor
  // moet het wel kunnen terugvinden om het te herstellen of te verwijderen.
  function visibleProducts(category) {
    return (productsByCategory[category.id] || []).filter((p) => isEditor || hasPhoto(p));
  }

  // Maakt het volledige overzicht met alle rubrieken.
  function buildAll() {
    shopSections.innerHTML = '';
    const specials = [];
    let anyProducts = false;

    categories.forEach((category) => {
      const products = visibleProducts(category);
      if (!products.length) return;
      anyProducts = true;

      // Alle artikelen tellen mee, ook die zonder foto (die enkel een editor
      // ziet): zo kan een rubriek bewust een eigen plaats krijgen.
      if (productsByCategory[category.id].length >= MIN_PRODUCTS_FOR_OWN_SECTION) {
        buildSection(() => categoryName(category), products.map((product) => ({ product, category })), false);
      } else {
        products.forEach((product) => specials.push({ product, category }));
      }
    });

    if (specials.length) {
      buildSection(() => t('shop_specials_title'), specials, true);
    }

    if (shopEmpty) shopEmpty.hidden = anyProducts;
  }

  // ---------- Product detail ----------

  const shopDetailLike = document.getElementById('shopDetailLike');
  const shopDetailTitle = document.getElementById('shopDetailTitle');
  const shopDetailImg = document.getElementById('shopDetailImg');
  const shopPreviewBox = document.getElementById('shopPreviewBox');
  const shopMaterialGroup = document.getElementById('shopMaterialGroup');
  const shopNotesGroup = document.getElementById('shopNotesGroup');
  const shopMaterialBtns = document.querySelectorAll('.shop-material-btn');
  const shopVariantRows = document.getElementById('shopVariantRows');
  const shopSurcharges = document.getElementById('shopSurcharges');
  const shopDetailTotal = document.getElementById('shopDetailTotal');
  const shopAddToCart = document.getElementById('shopAddToCart');
  const shopPreorderNote = document.getElementById('shopPreorderNote');
  const shopDetailProductNumber = document.getElementById('shopDetailProductNumber');
  const shopDetailEditBtn = document.getElementById('shopDetailEditBtn');
  const shopAdminTiles = document.getElementById('shopAdminTiles');
  const shopProductDescription = document.getElementById('shopProductDescription');
  const shopProductDescriptionText = document.getElementById('shopProductDescriptionText');
  const shopDetailBack = document.getElementById('shopDetailBack');
  const shopDetailPrev = document.getElementById('shopDetailPrev');
  const shopDetailNext = document.getElementById('shopDetailNext');
  const shopLightbox = document.getElementById('shopLightbox');
  const shopLightboxImg = document.getElementById('shopLightboxImg');
  const shopLightboxClose = document.getElementById('shopLightboxClose');
  const shopLightboxPrev = document.getElementById('shopLightboxPrev');
  const shopLightboxNext = document.getElementById('shopLightboxNext');

  let selectedMaterial = 'mat';
  let currentVariantRows = [];
  let currentSurchargeRows = [];

  // Is dit de rubriek Posters?
  function isPostersCategory(category) {
    return Boolean(category) && category.slug === 'posters';
  }

  // ========== 7. Artikel bekijken ==========

  // Past de teksten van het geopende artikel aan de gekozen taal aan.
  function refreshDetailLanguage() {
    if (!currentProduct || !currentCategory) return;
    const label = productTitle(currentProduct, currentCategory);
    if (shopDetailTitle) shopDetailTitle.textContent = label;
    if (shopDetailImg) shopDetailImg.alt = label;
    const description = productDescription(currentProduct);
    if (shopProductDescription) shopProductDescription.hidden = !description;
    if (shopProductDescriptionText) shopProductDescriptionText.textContent = description;

    if (shopDetailProductNumber) {
      shopDetailProductNumber.hidden = !isEditor;
      shopDetailProductNumber.textContent = isEditor ? `#${currentProduct.product_number}` : '';
    }
    if (shopDetailEditBtn) shopDetailEditBtn.hidden = !isEditor;

    const isPreorder = preorderIds.has(currentProduct.id);
    if (shopPreorderNote) shopPreorderNote.hidden = !isPreorder;
    if (shopAddToCart) shopAddToCart.textContent = t(isPreorder ? 'shop_preorder_add' : 'cart_add');
  }

  // Elk prijsveld van de rubriek (of, zonder prijsvelden, het artikel zelf)
  // krijgt zijn eigen rij met een losse aantal-kiezer, zodat je in één keer
  // meerdere maten/varianten tegelijk kan bestellen en meteen ziet hoe de
  // totaalprijs evolueert -- i.p.v. één gecombineerde keuzelijst.
  function buildVariantRows(product, category) {
    if (!shopVariantRows) return [];
    shopVariantRows.innerHTML = '';
    const configured = configuredFieldPrices(product, category);
    const rowDefs = configured.length
      ? configured.map(({ field, row }) => ({ field, unitCents: row.price_cents, stockQty: row.stock_qty }))
      : [{ field: null, unitCents: product.price_cents ?? 0, stockQty: product.stock_qty }];

    return rowDefs.map(({ field, unitCents, stockQty }) => {
      const rowEl = document.createElement('div');
      rowEl.className = 'shop-variant-row';

      const label = document.createElement('span');
      label.className = 'shop-variant-row-label';
      label.textContent = field ? `${field.label} — ${formatEuro(unitCents)}` : formatEuro(unitCents);
      rowEl.appendChild(label);

      // stockQty null/onbekend = niet bijgehouden door de editor -- dan
      // blijft dit gewoon weg, exact het gedrag van vóór deze functie.
      if (stockQty !== null && stockQty !== undefined) {
        const stockNote = document.createElement('span');
        if (stockQty > 0) {
          stockNote.className = 'stock-note stock-note--available';
          stockNote.textContent = `(${stockQty} ${t('stock_available_suffix')})`;
        } else {
          const leadTime = categoryLeadTime(category);
          if (leadTime) {
            stockNote.className = 'stock-note stock-note--lead-time';
            stockNote.textContent = `(${leadTime})`;
          }
        }
        if (stockNote.textContent) label.appendChild(stockNote);
      }

      const stepper = document.createElement('div');
      stepper.className = 'qty-stepper';
      const decBtn = document.createElement('button');
      decBtn.type = 'button';
      decBtn.className = 'qty-btn';
      decBtn.setAttribute('aria-label', '-');
      decBtn.textContent = '−';
      const qtyInput = document.createElement('input');
      qtyInput.type = 'number';
      qtyInput.className = 'qty-input';
      qtyInput.min = 0;
      qtyInput.value = 0;
      qtyInput.inputMode = 'numeric';
      const incBtn = document.createElement('button');
      incBtn.type = 'button';
      incBtn.className = 'qty-btn';
      incBtn.setAttribute('aria-label', '+');
      incBtn.textContent = '+';
      stepper.append(decBtn, qtyInput, incBtn);
      rowEl.appendChild(stepper);

      // Het gekozen aantal op deze regel.
      function currentQty() {
        return Math.max(0, parseInt(qtyInput.value, 10) || 0);
      }

      // Werkt de regel en het totaal bij na een wijziging van het aantal.
      function refreshRow() {
        const qty = currentQty();
        qtyInput.value = qty;
        updateDetailTotal();
      }

      decBtn.addEventListener('click', () => { qtyInput.value = Math.max(0, currentQty() - 1); refreshRow(); });
      incBtn.addEventListener('click', () => { qtyInput.value = currentQty() + 1; refreshRow(); });
      qtyInput.addEventListener('input', refreshRow);

      shopVariantRows.appendChild(rowEl);
      return { field, unitCents, qtyInput, currentQty, refreshRow };
    });
  }

  // Vaste kosten (bv. Verzendkosten) van de rubriek -- apart getoond met een
  // subtiele lijn, want dit is geen keuze per artikel maar komt één keer
  // bovenop de bestelling zodra je effectief iets selecteert.
  function buildSurchargeRows(category) {
    currentSurchargeRows = [];
    if (!shopSurcharges) return;
    shopSurcharges.innerHTML = '';
    const fields = categorySurchargeFields(category);
    shopSurcharges.hidden = fields.length === 0;

    currentSurchargeRows = fields.map((field) => {
      const row = document.createElement('div');
      row.className = 'shop-surcharge-row';

      const labelWrap = document.createElement('label');
      labelWrap.className = 'shop-surcharge-label';

      let checkbox = null;
      if (!field.mandatory) {
        checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.checked = true;
        checkbox.addEventListener('change', updateDetailTotal);
        labelWrap.appendChild(checkbox);
      }

      const text = document.createElement('span');
      text.textContent = field.mandatory ? field.label : `${field.label} (optioneel)`;
      labelWrap.appendChild(text);

      const price = document.createElement('span');
      price.className = 'shop-surcharge-price';
      price.textContent = formatEuro(field.price_cents);

      row.append(labelWrap, price);
      shopSurcharges.appendChild(row);
      return { field, checkbox };
    });
  }

  // Som van de verplichte en aangevinkte toeslagen.
  function acceptedSurchargeCents() {
    return currentSurchargeRows.reduce((sum, r) => {
      const accepted = r.field.mandatory || (r.checkbox ? r.checkbox.checked : true);
      return sum + (accepted ? r.field.price_cents : 0);
    }, 0);
  }

  // Welke vrijwillige toeslagen zijn aangevinkt?
  function acceptedSurchargeFieldIds() {
    return currentSurchargeRows
      .filter((r) => !r.field.mandatory && r.checkbox && r.checkbox.checked)
      .map((r) => r.field.id);
  }

  // Rekent het totaal uit en toont het.
  function updateDetailTotal() {
    const subtotal = currentVariantRows.reduce((sum, row) => sum + row.unitCents * row.currentQty(), 0);
    const total = subtotal > 0 ? subtotal + acceptedSurchargeCents() : 0;
    if (shopDetailTotal) {
      shopDetailTotal.textContent = total > 0 ? `${t('checkout_summary_total')}: ${formatEuro(total)}` : '';
    }
    if (shopAddToCart) shopAddToCart.disabled = total <= 0;
  }

  // Past de voorbeeld-doos aan op de natuurlijke afmetingen van de foto,
  // zodat een liggende of staande mockup-foto ook zo getoond wordt.
  function sizePreviewToImage() {
    if (!shopPreviewBox || !shopDetailImg) return;
    // Past de grootte toe zodra de foto geladen is.
    const apply = () => {
      const nw = shopDetailImg.naturalWidth || 1;
      const nh = shopDetailImg.naturalHeight || 1;
      const scale = Math.min(PREVIEW_MAX_WIDTH / nw, PREVIEW_MAX_LONG_SIDE / nh);
      shopPreviewBox.style.width = Math.round(nw * scale) + 'px';
      shopPreviewBox.style.height = Math.round(nh * scale) + 'px';
    };
    if (shopDetailImg.complete && shopDetailImg.naturalWidth) apply();
    else shopDetailImg.addEventListener('load', apply, { once: true });
  }

  // Toont de huidige foto, met pijltjes als er meer zijn.
  function renderCurrentImage() {
    if (!currentImages.length || !shopDetailImg) return;
    shopDetailImg.src = currentImages[currentImageIndex];

    const showNav = currentImages.length > 1;
    if (shopDetailPrev) shopDetailPrev.hidden = !showNav;
    if (shopDetailNext) shopDetailNext.hidden = !showNav;

    // Als de grote lightbox al open staat (bv. je navigeerde met de
    // pijltjestoetsen terwijl je ingezoomd was), meteen mee bijwerken.
    if (shopLightboxImg && shopLightbox && !shopLightbox.hidden) {
      shopLightboxImg.src = currentImages[currentImageIndex];
      if (shopLightboxPrev) shopLightboxPrev.hidden = !showNav;
      if (shopLightboxNext) shopLightboxNext.hidden = !showNav;
    }

    sizePreviewToImage();
  }

  // Gaat naar een foto op volgnummer. Na de laatste komt weer de eerste.
  function showImageAtIndex(index) {
    if (!currentImages.length) return;
    currentImageIndex = (index + currentImages.length) % currentImages.length;
    renderCurrentImage();
  }

  // Klikken op de foto zelf (niet op de pijltjes ernaast) toont ze in het
  // groot, zelfde lightbox-opmaak als bij de albums.
  function openShopLightbox() {
    if (!shopLightbox || !shopLightboxImg || !currentImages.length) return;
    shopLightboxImg.src = currentImages[currentImageIndex];
    shopLightboxImg.alt = shopDetailImg ? shopDetailImg.alt : '';
    const showNav = currentImages.length > 1;
    if (shopLightboxPrev) shopLightboxPrev.hidden = !showNav;
    if (shopLightboxNext) shopLightboxNext.hidden = !showNav;
    shopLightbox.hidden = false;
  }

  // Verbergt de vergrote foto.
  function closeShopLightbox() {
    if (!shopLightbox) return;
    shopLightbox.hidden = true;
    shopLightboxImg.src = '';
  }

  // Opent de pagina van één artikel.
  function openProductDetail(product, category, images) {
    currentProduct = product;
    currentCategory = category;
    currentImages = images;
    if (shopDetailLike) {
      shopDetailLike.replaceChildren(buildLikeButton(product.id));
      refreshLikeButtons(product.id);
    }
    currentImageIndex = 0;

    refreshDetailLanguage();
    renderCurrentImage();

    currentVariantRows = buildVariantRows(product, category);
    buildSurchargeRows(category);
    updateDetailTotal();

    const isPosters = isPostersCategory(category);
    if (shopMaterialGroup) shopMaterialGroup.hidden = !isPosters;
    if (shopNotesGroup) shopNotesGroup.hidden = !isPosters;

    shopSections.hidden = true;
    if (shopEmpty) shopEmpty.hidden = true;
    shopDetail.hidden = false;
  }

  // Sluit het artikel en toont weer het overzicht.
  function closeProductDetail() {
    currentProduct = null;
    currentCategory = null;
    currentImages = [];
    currentImageIndex = 0;
    currentVariantRows = [];
    currentSurchargeRows = [];
    shopDetail.hidden = true;
    shopSections.hidden = false;
    if (shopEmpty) shopEmpty.hidden = shopSections.children.length > 0;
    closeShopLightbox();
  }

  // Een artikel (en de vergrote foto ervan) openen is een eigen stap in de
  // browsergeschiedenis, zie ook gallery.js: "terug" sluit dan eerst dat, i.p.v.
  // de shop te verlaten. history.state: { product, zoom, pushed }
  function leaveProductDetail() {
    closeProductDetail();
    if (history.state?.pushed) history.back();
    else history.replaceState(null, '', window.location.pathname);
  }

  // Vergroot de foto, als eigen stap in de browsergeschiedenis.
  function zoomShopImage() {
    openShopLightbox();
    history.pushState({ ...history.state, zoom: true }, '');
  }

  // Sluit de vergrote foto en gaat één stap terug.
  function leaveShopLightbox() {
    closeShopLightbox();
    if (history.state?.zoom) history.back();
  }

  // Toont wat bij een stap in de browsergeschiedenis hoort (terugknop).
  function showHistoryState(state) {
    const found = state?.product ? findProductById(state.product) : null;
    if (!found || !hasPhoto(found.product)) {
      if (currentProduct) closeProductDetail();
      return;
    }
    if (!currentProduct || currentProduct.id !== found.product.id) {
      openProductDetail(found.product, found.category, productImageUrls(found.product));
    }
    if (state.zoom) openShopLightbox();
    else closeShopLightbox();
  }

  window.addEventListener('popstate', (e) => showHistoryState(e.state));

  if (shopDetailBack) shopDetailBack.addEventListener('click', leaveProductDetail);
  if (shopDetailEditBtn) {
    shopDetailEditBtn.addEventListener('click', () => {
      if (currentProduct && currentCategory) openShopProductModal(currentProduct, currentCategory);
    });
  }
  if (shopDetailPrev) shopDetailPrev.addEventListener('click', () => showImageAtIndex(currentImageIndex - 1));
  if (shopDetailNext) shopDetailNext.addEventListener('click', () => showImageAtIndex(currentImageIndex + 1));
  if (shopDetailImg) shopDetailImg.addEventListener('click', zoomShopImage);
  if (shopLightboxClose) shopLightboxClose.addEventListener('click', leaveShopLightbox);
  if (shopLightboxPrev) shopLightboxPrev.addEventListener('click', () => showImageAtIndex(currentImageIndex - 1));
  if (shopLightboxNext) shopLightboxNext.addEventListener('click', () => showImageAtIndex(currentImageIndex + 1));
  if (shopLightbox) {
    shopLightbox.addEventListener('click', (e) => {
      if (e.target === shopLightbox) leaveShopLightbox();
    });
  }

  document.addEventListener('keydown', (e) => {
    if (shopLightbox && !shopLightbox.hidden && e.key === 'Escape') { leaveShopLightbox(); return; }
    if (shopDetail.hidden) return;
    if (e.key === 'ArrowRight') showImageAtIndex(currentImageIndex + 1);
    if (e.key === 'ArrowLeft') showImageAtIndex(currentImageIndex - 1);
  });

  shopMaterialBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      shopMaterialBtns.forEach((b) => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      selectedMaterial = btn.getAttribute('data-material');
    });
  });

  if (shopAddToCart) {
    shopAddToCart.addEventListener('click', () => {
      if (!currentProduct || !currentCategory || !window.astrorafCart) return;
      const isPosters = isPostersCategory(currentCategory);
      const material = isPosters ? selectedMaterial : null;
      const rowsToAdd = currentVariantRows.filter((row) => row.currentQty() > 0);
      if (!rowsToAdd.length) return;

      const acceptedSurcharges = acceptedSurchargeFieldIds();

      rowsToAdd.forEach((row) => {
        window.astrorafCart.add({
          id: ['product', currentProduct.id, row.field ? row.field.id : null, material].filter(Boolean).join('-'),
          productId: currentProduct.id,
          categoryId: currentCategory.id,
          label: productTitle(currentProduct, currentCategory),
          categoryLabel: categoryName(currentCategory),
          image: currentImages[0] || '',
          fieldId: row.field ? row.field.id : null,
          fieldLabel: row.field ? row.field.label : null,
          material,
          preorder: preorderIds.has(currentProduct.id),
          qty: row.currentQty(),
          unitPriceCents: row.unitCents,
          acceptedSurchargeFieldIds: acceptedSurcharges,
        });
        row.qtyInput.value = 0;
        row.refreshRow();
      });

      const originalText = shopAddToCart.textContent;
      shopAddToCart.classList.add('is-added');
      shopAddToCart.textContent = '✓';
      setTimeout(() => {
        shopAddToCart.classList.remove('is-added');
        shopAddToCart.textContent = originalText;
      }, 1200);
    });
  }

  // ========== 8. Artikel toevoegen of bewerken ==========

  // Wist een artikel met zijn foto's, na bevestiging.
  async function deleteShopProduct(product) {
    if (!window.confirm('Dit artikel volledig verwijderen? Dit kan niet ongedaan gemaakt worden.')) return;
    try {
      const { data: images } = await supabaseClient
        .from('shop_product_images')
        .select('storage_path')
        .eq('product_id', product.id);
      const paths = (images || []).map((img) => img.storage_path);
      if (paths.length) await supabaseClient.storage.from(STORAGE_BUCKET).remove(paths);

      const { error } = await supabaseClient.from('shop_products').delete().eq('id', product.id);
      if (error) throw error;
      window.location.reload();
    } catch (err) {
      console.error('AstroRaf: artikel verwijderen mislukt', err);
      window.alert(`Mislukt: ${err.message || err}`);
    }
  }

  // Het grote formulier voor een nieuw of bestaand artikel.
  function openShopProductModal(product, category) {
    const isEdit = Boolean(product);
    const { panel } = buildModal(isEdit ? 'Artikel bewerken' : 'Nieuw artikel');

    if (isEdit) {
      const numberLine = document.createElement('p');
      numberLine.className = 'admin-status';
      numberLine.innerHTML = `Artikelnummer: <strong>#${product.product_number}</strong> — gebruik dit nummer om foto's te koppelen op de albumpagina.`;
      panel.appendChild(numberLine);
    }

    const form = document.createElement('form');
    form.className = 'checkout-form';
    form.id = `shopProductForm-${product ? product.id : 'new'}`;

    // Rubriek kiezen/aanmaken
    const categoryField = document.createElement('label');
    categoryField.className = 'form-field';
    const categorySpan = document.createElement('span');
    categorySpan.textContent = 'Rubriek';
    const categorySelect = document.createElement('select');
    categories.forEach((cat) => {
      const opt = document.createElement('option');
      opt.value = cat.id;
      opt.textContent = cat.name_nl;
      if (isEdit && cat.id === category.id) opt.selected = true;
      categorySelect.appendChild(opt);
    });
    const newOpt = document.createElement('option');
    newOpt.value = '__new__';
    newOpt.textContent = '+ Nieuwe rubriek...';
    categorySelect.appendChild(newOpt);
    categoryField.appendChild(categorySpan);
    categoryField.appendChild(categorySelect);

    const categoryFieldsBtn = document.createElement('button');
    categoryFieldsBtn.type = 'button';
    categoryFieldsBtn.className = 'back-link shop-manage-fields-btn';
    categoryFieldsBtn.textContent = 'Velden beheren';
    categoryField.appendChild(categoryFieldsBtn);

    form.appendChild(categoryField);

    const newCategoryFields = document.createElement('div');
    newCategoryFields.hidden = categories.length > 0;
    const newNameInputs = {};
    [['name_nl', 'Rubrieknaam (NL)', true], ['name_en', 'Rubrieknaam (EN)', false], ['name_fr', 'Rubrieknaam (FR)', false], ['name_de', 'Rubrieknaam (DE)', false]]
      .forEach(([key, label, required]) => {
        const field = document.createElement('label');
        field.className = 'form-field';
        const span = document.createElement('span');
        span.textContent = label;
        const input = document.createElement('input');
        input.type = 'text';
        input.maxLength = 60;
        input.dataset.requiredWhenNew = required ? '1' : '';
        field.appendChild(span);
        field.appendChild(input);
        newCategoryFields.appendChild(field);
        newNameInputs[key] = input;
      });
    form.appendChild(newCategoryFields);

    // "required" enkel aanzetten terwijl het veld ook echt zichtbaar is --
    // anders probeert de browser bij het opslaan een verborgen verplicht
    // veld te focussen en crasht met "An invalid form control is not
    // focusable" i.p.v. gewoon te valideren.
    function syncNewCategoryVisibility() {
      const isNew = categorySelect.value === '__new__';
      newCategoryFields.hidden = !isNew;
      Object.values(newNameInputs).forEach((input) => {
        input.required = isNew && input.dataset.requiredWhenNew === '1';
      });
    }

    // Titel/beschrijving/prijs
    const textInputs = {};
    [
      ['title_nl', 'Titel (NL)', 'input'],
      ['title_en', 'Titel (EN)', 'input'],
      ['title_fr', 'Titel (FR)', 'input'],
      ['title_de', 'Titel (DE)', 'input'],
      ['description_nl', 'Beschrijving (NL)', 'textarea'],
      ['description_en', 'Beschrijving (EN)', 'textarea'],
      ['description_fr', 'Beschrijving (FR)', 'textarea'],
      ['description_de', 'Beschrijving (DE)', 'textarea'],
      ['price_cents', 'Prijs (€)', 'euro'],
    ].forEach(([key, label, tag]) => {
      const field = document.createElement('label');
      field.className = 'form-field';
      const span = document.createElement('span');
      span.textContent = label;
      const input = document.createElement(tag === 'textarea' ? 'textarea' : 'input');
      if (tag === 'input') { input.type = 'text'; input.maxLength = 80; }
      else if (tag === 'euro') { input.type = 'text'; input.inputMode = 'decimal'; input.placeholder = '0,00'; }
      else { input.rows = 3; input.maxLength = 2000; }
      input.value = isEdit ? (tag === 'euro' ? centsToEuroInputValue(product[key]) : product[key] || '') : '';
      field.appendChild(span);
      field.appendChild(input);
      form.appendChild(field);
      textInputs[key] = input;
    });

    // Vinkje "Nog niet beschikbaar / pre-order"
    const preorderInput = document.createElement('input');
    preorderInput.type = 'checkbox';
    preorderInput.checked = isEdit && preorderIds.has(product.id);
    preorderInput.disabled = !preorderReady;
    const preorderField = document.createElement('label');
    preorderField.className = 'form-field shop-mandatory-field';
    const preorderSpan = document.createElement('span');
    preorderSpan.textContent = preorderReady
      ? 'Nog niet beschikbaar (pre-order): klanten zien een label en kunnen al bestellen'
      : 'Nog niet beschikbaar (pre-order): staat automatisch aan bij T-shirts. Voer SQL 31 uit in Supabase om dit zelf te kiezen';
    preorderField.append(preorderInput, preorderSpan);
    form.appendChild(preorderField);

    // Prijs per variant-veld van de gekozen rubriek (vervangt de vlakke
    // prijs hierboven zodra de rubriek eigen velden heeft).
    const priceCentsFieldWrapper = textInputs.price_cents.parentElement;
    const flatStockStepper = buildStockStepper(isEdit ? product.stock_qty : null);
    priceCentsFieldWrapper.insertAdjacentElement('afterend', flatStockStepper.wrapper);
    const priceFieldsContainer = document.createElement('div');
    form.insertBefore(priceFieldsContainer, flatStockStepper.wrapper.nextSibling);
    let fieldPriceInputs = {};
    let fieldStockSteppers = {};

    // Toont per prijsveld een vak voor prijs en voorraad.
    function renderFieldPriceInputs(categoryId) {
      priceFieldsContainer.innerHTML = '';
      fieldPriceInputs = {};
      fieldStockSteppers = {};
      const fields = categoryId && categoryId !== '__new__'
        ? (categoryFieldsById[categoryId] || []).filter((f) => f.field_type === 'variant').slice().sort((a, b) => a.sort_order - b.sort_order)
        : [];
      priceCentsFieldWrapper.hidden = fields.length > 0;
      flatStockStepper.wrapper.hidden = fields.length > 0;

      fields.forEach((field) => {
        const wrapper = document.createElement('label');
        wrapper.className = 'form-field';
        const span = document.createElement('span');
        span.textContent = `${field.label} (€)`;
        const input = document.createElement('input');
        input.type = 'text'; input.inputMode = 'decimal'; input.placeholder = '0,00';
        const existing = isEdit ? (product.shop_product_field_prices || []).find((r) => r.field_id === field.id) : null;
        input.value = centsToEuroInputValue(existing ? existing.price_cents : 0);
        wrapper.append(span, input);
        priceFieldsContainer.appendChild(wrapper);
        fieldPriceInputs[field.id] = input;

        const stockStepper = buildStockStepper(existing ? existing.stock_qty : null);
        priceFieldsContainer.appendChild(stockStepper.wrapper);
        fieldStockSteppers[field.id] = stockStepper;
      });
    }

    // De knop voor prijsvelden werkt enkel als er een bestaande rubriek gekozen is.
    function syncFieldsBtnState() {
      const val = categorySelect.value;
      categoryFieldsBtn.disabled = !val || val === '__new__';
    }

    // Productietijd van de GEKOZEN rubriek (bv. "3 weken") -- getoond op de
    // shoppagina i.p.v. de groene voorraad-badge zodra een type/artikel op
    // 0 staat. Hier naast de voorraad zelf, want dat is het moment waarop je
    // dit nodig hebt -- niet verstopt in een apart "Velden beheren"-scherm.
    const leadTimeContainer = document.createElement('div');
    form.insertBefore(leadTimeContainer, priceFieldsContainer.nextSibling);
    let leadTimeInputs = {};

    // Geen eigen opslaan-knop hier -- de velden worden gewoon mee bewaard
    // door de ene opslaan-knop onderaan het hele formulier.
    function renderLeadTimeInputs(categoryId) {
      leadTimeContainer.innerHTML = '';
      leadTimeInputs = {};
      const cat = categories.find((c) => c.id === categoryId);
      if (!cat) return;

      const heading = document.createElement('p');
      heading.className = 'admin-status';
      heading.textContent = `Productietijd bij 0 voorraad voor rubriek "${cat.name_nl}" (optioneel, leeg = geen melding):`;
      leadTimeContainer.appendChild(heading);

      [['lead_time_nl', 'Productietijd (NL)'], ['lead_time_en', 'Productietijd (EN)'], ['lead_time_fr', 'Productietijd (FR)'], ['lead_time_de', 'Productietijd (DE)']]
        .forEach(([key, labelText]) => {
          const field = document.createElement('label');
          field.className = 'form-field';
          const span = document.createElement('span');
          span.textContent = labelText;
          const input = document.createElement('input');
          input.type = 'text';
          input.maxLength = 40;
          input.placeholder = key === 'lead_time_nl' ? 'bv. 3 weken' : '';
          input.value = cat[key] || '';
          field.append(span, input);
          leadTimeContainer.appendChild(field);
          leadTimeInputs[key] = input;
        });
    }

    categoryFieldsBtn.addEventListener('click', () => {
      const cat = categories.find((c) => c.id === categorySelect.value);
      if (cat) openCategoryFieldsModal(cat, () => renderFieldPriceInputs(categorySelect.value));
    });

    categorySelect.addEventListener('change', () => {
      syncNewCategoryVisibility();
      renderFieldPriceInputs(categorySelect.value);
      renderLeadTimeInputs(categorySelect.value);
      syncFieldsBtnState();
    });
    if (!categories.length) categorySelect.value = '__new__';
    syncNewCategoryVisibility();
    renderFieldPriceInputs(categorySelect.value);
    renderLeadTimeInputs(categorySelect.value);
    syncFieldsBtnState();

    // Optionele basisfoto (zoeken op bijschrift)
    let selectedPhotoId = null;
    const photoField = document.createElement('div');
    photoField.className = 'form-field';
    const photoLabel = document.createElement('span');
    photoLabel.className = 'shop-photo-link-label';
    photoLabel.textContent = 'Koppel artikel met bestaande albumfoto\n(optioneel, enkel voor eigen referentie)';
    const photoSearchRow = document.createElement('div');
    photoSearchRow.className = 'shop-photo-search-row';
    const photoSearchInput = document.createElement('input');
    photoSearchInput.type = 'text';
    photoSearchInput.placeholder = 'Zoek op bijschrift...';
    const photoSearchBtn = document.createElement('button');
    photoSearchBtn.type = 'button';
    photoSearchBtn.className = 'checkout-submit shop-photo-search-btn';
    photoSearchBtn.textContent = 'Zoeken';
    photoSearchRow.appendChild(photoSearchInput);
    photoSearchRow.appendChild(photoSearchBtn);
    const photoResults = document.createElement('div');
    photoResults.className = 'shop-photo-results';
    const photoSelected = document.createElement('p');
    photoSelected.className = 'admin-status';
    photoField.appendChild(photoLabel);
    photoField.appendChild(photoSearchRow);
    photoField.appendChild(photoResults);
    photoField.appendChild(photoSelected);

    // Toont welke albumfoto gekozen is, met een link om te wissen.
    function renderPhotoSelection(label) {
      selectedPhotoId = label ? selectedPhotoId : null;
      photoSelected.innerHTML = label
        ? `Geselecteerd: ${label} — <a href="#" class="shop-photo-clear">wissen</a>`
        : '';
      const clearLink = photoSelected.querySelector('.shop-photo-clear');
      if (clearLink) {
        clearLink.addEventListener('click', (e) => {
          e.preventDefault();
          selectedPhotoId = null;
          renderPhotoSelection(null);
        });
      }
    }

    if (isEdit && product.album_photo_id) {
      supabaseClient.from('album_photos').select('id,caption_nl').eq('id', product.album_photo_id).single()
        .then(({ data }) => {
          if (data) { selectedPhotoId = data.id; renderPhotoSelection(data.caption_nl || '(zonder bijschrift)'); }
        });
    }

    // Enter zoekt, i.p.v. het hele artikel al op te slaan.
    photoSearchInput.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      photoSearchBtn.click();
    });

    photoSearchBtn.addEventListener('click', async () => {
      const term = photoSearchInput.value.trim();
      photoResults.innerHTML = '';
      if (!term) return;
      const { data: photos, error } = await supabaseClient
        .from('album_photos')
        .select('id,storage_path,caption_nl')
        .ilike('caption_nl', `%${term}%`)
        .limit(20);
      if (error) { photoResults.textContent = `Mislukt: ${error.message}`; return; }
      (photos || []).forEach((p) => {
        const row = document.createElement('button');
        row.type = 'button';
        row.className = 'shop-photo-result';
        const thumb = document.createElement('img');
        thumb.src = mockupUrl(p.storage_path);
        row.appendChild(thumb);
        const caption = document.createElement('span');
        caption.textContent = p.caption_nl || '(zonder bijschrift)';
        row.appendChild(caption);
        row.addEventListener('click', () => {
          selectedPhotoId = p.id;
          renderPhotoSelection(p.caption_nl || '(zonder bijschrift)');
          photoResults.innerHTML = '';
        });
        photoResults.appendChild(row);
      });
      if (!photos?.length) photoResults.textContent = 'Geen foto\'s gevonden.';
    });

    // Mockup-foto's -- opgebouwd als een eigen lijst (i.p.v. enkel het kale
    // bestandskiezer-element) zodat je voor het opslaan nog foto's kan
    // toevoegen/verwijderen/herordenen, ook als je de kiezer meermaals open
    // doet (anders vervangt elke nieuwe keuze gewoon de vorige).
    const mockupField = document.createElement('div');
    mockupField.className = 'form-field';
    const mockupSpan = document.createElement('span');
    mockupSpan.textContent = "Mockup-foto's (bv. deze foto gedrukt op een T-shirt) — voeg er gerust 2 of meer toe. Zonder foto is het artikel niet zichtbaar voor bezoekers.";
    mockupField.appendChild(mockupSpan);

    const mockupPickBtn = document.createElement('button');
    mockupPickBtn.type = 'button';
    mockupPickBtn.className = 'checkout-submit';
    mockupPickBtn.textContent = 'Foto toevoegen';
    const mockupPickRow = document.createElement('div');
    mockupPickRow.className = 'shop-add-photo-row';
    mockupPickRow.appendChild(mockupPickBtn);

    const mockupFilePicker = document.createElement('input');
    mockupFilePicker.type = 'file';
    mockupFilePicker.accept = 'image/jpeg,image/png,image/webp';
    mockupFilePicker.multiple = true;
    mockupFilePicker.hidden = true;
    mockupField.appendChild(mockupFilePicker);

    const mockupList = document.createElement('div');
    mockupList.className = 'shop-mockup-list';
    const existingImagesHolder = document.createElement('div');
    mockupField.append(existingImagesHolder, mockupList, mockupPickRow);

    form.appendChild(mockupField);
    form.appendChild(photoField);

    let pendingMockupFiles = [];
    // Bestaande foto's die bij het opslaan weg moeten. Pas dan, zodat sluiten
    // zonder opslaan niets verandert.
    const existingImages = isEdit ? (product.shop_product_images || []).slice().sort((a, b) => a.sort_order - b.sort_order) : [];
    const imagesToRemove = new Set();
    // Mislukt een nieuw artikel halverwege (bv. bij het uploaden), dan werkt
    // een tweede poging hiermee verder i.p.v. een dubbel artikel te maken.
    let savedProduct = isEdit ? product : null;
    let uploadedCount = 0;
    let dragMockupIndex = null;

    // Toont de gekozen foto's; versleep ze om de volgorde te wijzigen.
    function renderMockupList() {
      mockupList.innerHTML = '';
      pendingMockupFiles.forEach((entry, index) => {
        const row = document.createElement('div');
        row.className = 'shop-mockup-row';
        row.draggable = true;

        const handle = document.createElement('span');
        handle.className = 'shop-category-field-handle';
        handle.setAttribute('aria-label', 'Verslepen om volgorde te wijzigen');
        handle.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="6" r="1.4"/><circle cx="15" cy="6" r="1.4"/><circle cx="9" cy="12" r="1.4"/><circle cx="15" cy="12" r="1.4"/><circle cx="9" cy="18" r="1.4"/><circle cx="15" cy="18" r="1.4"/></svg>';
        row.appendChild(handle);

        const thumb = document.createElement('img');
        thumb.className = 'shop-mockup-thumb';
        thumb.src = entry.previewUrl;
        row.appendChild(thumb);

        const name = document.createElement('span');
        name.className = 'shop-mockup-name';
        name.textContent = entry.file.name;
        row.appendChild(name);

        const removeBtn = document.createElement('button');
        removeBtn.type = 'button';
        removeBtn.className = 'shop-category-field-remove';
        removeBtn.setAttribute('aria-label', 'Foto verwijderen');
        removeBtn.innerHTML = trashSvg();
        removeBtn.addEventListener('click', () => {
          URL.revokeObjectURL(entry.previewUrl);
          pendingMockupFiles.splice(index, 1);
          renderMockupList();
        });
        row.appendChild(removeBtn);

        row.addEventListener('dragstart', () => {
          dragMockupIndex = index;
          row.classList.add('is-dragging');
        });
        row.addEventListener('dragend', () => row.classList.remove('is-dragging'));
        row.addEventListener('dragover', (e) => {
          e.preventDefault();
          if (dragMockupIndex !== null && dragMockupIndex !== index) row.classList.add('is-drag-over');
        });
        row.addEventListener('dragleave', () => row.classList.remove('is-drag-over'));
        row.addEventListener('drop', (e) => {
          e.preventDefault();
          row.classList.remove('is-drag-over');
          if (dragMockupIndex === null || dragMockupIndex === index) return;
          const [moved] = pendingMockupFiles.splice(dragMockupIndex, 1);
          pendingMockupFiles.splice(index, 0, moved);
          dragMockupIndex = null;
          renderMockupList();
        });

        mockupList.appendChild(row);
      });
    }

    mockupPickBtn.addEventListener('click', () => mockupFilePicker.click());
    mockupFilePicker.addEventListener('change', () => {
      Array.from(mockupFilePicker.files || []).forEach((file) => {
        pendingMockupFiles.push({ file, previewUrl: URL.createObjectURL(file) });
      });
      mockupFilePicker.value = '';
      renderMockupList();
    });

    // Knop + statusregel staan NIET in het formulier zelf -- ze worden
    // helemaal onderaan het paneel geplaatst (zie panel.appendChild
    // hieronder), onder de bestaande mockup-foto's. Het "form"-attribuut
    // koppelt de knop toch aan dit formulier, inclusief validatie/submit.
    const submitBtn = document.createElement('button');
    submitBtn.type = 'submit';
    submitBtn.className = 'checkout-submit';
    submitBtn.textContent = isEdit ? 'Opslaan' : 'Artikel aanmaken';
    submitBtn.setAttribute('form', form.id);

    const status = document.createElement('p');
    status.className = 'admin-status';

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      submitBtn.disabled = true;
      try {
        let categoryId = categorySelect.value;
        if (categoryId === '__new__') {
          const nameNl = newNameInputs.name_nl.value.trim();
          if (!nameNl) { status.textContent = 'Vul een rubrieknaam in.'; submitBtn.disabled = false; return; }
          status.textContent = 'Rubriek aanmaken...';
          const { data: { session } } = await supabaseClient.auth.getSession();
          const { data: newCategory, error: categoryError } = await supabaseClient
            .from('shop_categories')
            .insert({
              slug: slugify(nameNl),
              sort_order: nextCategorySortOrder(),
              name_nl: nameNl,
              name_en: newNameInputs.name_en.value.trim() || null,
              name_fr: newNameInputs.name_fr.value.trim() || null,
              name_de: newNameInputs.name_de.value.trim() || null,
              created_by: session ? session.user.email : null,
            })
            .select()
            .single();
          if (categoryError) throw categoryError;
          categories.push(newCategory);
          categoryId = newCategory.id;
          // Meteen selecteren, zodat een tweede poging ze niet nog eens aanmaakt.
          const createdOpt = document.createElement('option');
          createdOpt.value = categoryId;
          createdOpt.textContent = nameNl;
          categorySelect.insertBefore(createdOpt, newOpt);
          categorySelect.value = categoryId;
          syncNewCategoryVisibility();
          syncFieldsBtnState();
        }

        // Productietijd van de rubriek wordt mee bewaard door deze ene knop
        // (geen apart "Productietijd opslaan"-knopje) -- leeg bij een nieuwe
        // rubriek, want die bestaat nog niet op het moment dat de velden
        // gebouwd werden; gewoon op een volgende bewerking in te vullen.
        if (Object.keys(leadTimeInputs).length) {
          const leadTimeUpdates = {};
          Object.keys(leadTimeInputs).forEach((key) => { leadTimeUpdates[key] = leadTimeInputs[key].value.trim() || null; });
          const { error: leadTimeError } = await supabaseClient.from('shop_categories').update(leadTimeUpdates).eq('id', categoryId);
          if (leadTimeError) throw leadTimeError;
          const cat = categories.find((c) => c.id === categoryId);
          if (cat) Object.assign(cat, leadTimeUpdates);
        }

        const fields = {};
        Object.keys(textInputs).forEach((key) => {
          fields[key] = key === 'price_cents'
            ? eurosToCents(textInputs[key].value)
            : textInputs[key].value.trim() || null;
        });
        // Enkel betekenisvol zolang de rubriek geen eigen variant-velden heeft
        // (zie flatStockStepper.wrapper.hidden hierboven) -- anders blijft dit
        // gewoon ongebruikt staan in de database, de velden-stock geldt dan.
        fields.stock_qty = flatStockStepper.getValue();
        if (preorderReady) fields.preorder = preorderInput.checked;

        const alreadySaved = Boolean(savedProduct);
        if (alreadySaved) {
          const { error } = await supabaseClient
            .from('shop_products')
            .update({ ...fields, category_id: categoryId, album_photo_id: selectedPhotoId || null })
            .eq('id', savedProduct.id);
          if (error) throw error;
        } else {
          const { data: newProduct, error } = await supabaseClient
            .from('shop_products')
            .insert({ ...fields, category_id: categoryId, album_photo_id: selectedPhotoId || null })
            .select()
            .single();
          if (error) throw error;
          savedProduct = newProduct;
        }

        if (alreadySaved) {
          await supabaseClient.from('shop_product_field_prices').delete().eq('product_id', savedProduct.id);
        }
        const fieldPriceRows = Object.entries(fieldPriceInputs).map(([fieldId, input]) => ({
          product_id: savedProduct.id,
          field_id: fieldId,
          price_cents: eurosToCents(input.value),
          stock_qty: fieldStockSteppers[fieldId] ? fieldStockSteppers[fieldId].getValue() : null,
        }));
        if (fieldPriceRows.length) {
          const { error: fieldPriceError } = await supabaseClient.from('shop_product_field_prices').insert(fieldPriceRows);
          if (fieldPriceError) throw fieldPriceError;
        }

        if (selectedPhotoId) {
          await supabaseClient
            .from('shop_product_photo_links')
            .insert({ product_id: savedProduct.id, photo_id: selectedPhotoId })
            .then(() => {}, () => {}); // dubbele koppeling (al gelinkt) stil negeren
        }

        if (pendingMockupFiles.length) {
          // Na de hoogste bestaande volgorde: na verwijderingen kan die hoger
          // liggen dan het aantal foto's.
          const base = existingImages.reduce((max, img) => Math.max(max, img.sort_order + 1), 0);
          const total = pendingMockupFiles.length;
          for (let i = 0; i < total; i += 1) {
            status.textContent = `Mockup-foto ${i + 1}/${total} comprimeren...`;
            const compressed = await compressImage(pendingMockupFiles[0].file);
            const path = `shop/${categoryId}/${crypto.randomUUID()}.jpg`;
            status.textContent = `Mockup-foto ${i + 1}/${total} uploaden...`;
            const { error: uploadError } = await supabaseClient.storage
              .from(STORAGE_BUCKET)
              .upload(path, compressed, { contentType: 'image/jpeg' });
            if (uploadError) throw uploadError;
            const { error: imageError } = await supabaseClient
              .from('shop_product_images')
              .insert({ product_id: savedProduct.id, storage_path: path, sort_order: base + uploadedCount });
            if (imageError) throw imageError;
            uploadedCount += 1;
            URL.revokeObjectURL(pendingMockupFiles.shift().previewUrl);
            renderMockupList();
          }
        }

        // Pas nu de oude foto's weg: de nieuwe staan er al.
        if (imagesToRemove.size) {
          status.textContent = "Oude foto's verwijderen...";
          const toRemove = existingImages.filter((img) => imagesToRemove.has(img.id));
          const { error: removeError } = await supabaseClient
            .from('shop_product_images')
            .delete()
            .in('id', toRemove.map((img) => img.id));
          if (removeError) throw removeError;
          const { error: storageError } = await supabaseClient.storage
            .from(STORAGE_BUCKET)
            .remove(toRemove.map((img) => img.storage_path));
          // Niet blokkerend: het bestand is nergens meer aan gekoppeld.
          if (storageError) console.error('AstroRaf: oud fotobestand opruimen mislukt', storageError);
        }

        status.textContent = 'Opgeslagen, pagina wordt herladen...';
        window.location.reload();
      } catch (err) {
        console.error('AstroRaf: artikel opslaan mislukt', err);
        status.textContent = `Mislukt: ${err.message || err}`;
        submitBtn.disabled = false;
      }
    });

    panel.appendChild(form);

    if (existingImages.length) {
      const imagesHeading = document.createElement('p');
      imagesHeading.className = 'admin-status';
      imagesHeading.textContent = "Bestaande mockup-foto's (vuilbakje = verwijderen bij het opslaan, nog eens klikken = toch behouden):";
      existingImagesHolder.appendChild(imagesHeading);

      const imagesGrid = document.createElement('div');
      imagesGrid.className = 'shop-edit-images';
      existingImagesHolder.appendChild(imagesGrid);

      existingImages.forEach((image) => {
        const thumb = document.createElement('div');
        thumb.className = 'shop-edit-thumb';
        const img = document.createElement('img');
        img.src = mockupUrl(image.storage_path);
        thumb.appendChild(img);
        const removeBtn = makeIconButton('icon-btn-delete', trashSvg(), 'Foto verwijderen', () => {
          const remove = !imagesToRemove.has(image.id);
          if (remove) imagesToRemove.add(image.id);
          else imagesToRemove.delete(image.id);
          thumb.classList.toggle('is-removed', remove);
          removeBtn.setAttribute('aria-pressed', String(remove));
        });
        removeBtn.setAttribute('aria-pressed', 'false');
        thumb.appendChild(removeBtn);
        imagesGrid.appendChild(thumb);
      });
    }

    // Helemaal onderaan: de opslaan-knop staat na de bestaande mockup-foto's
    // (zie het "form"-attribuut hierboven), de verwijderknop blijft als
    // allerlaatste (destructieve actie, bewust niet vóór "Opslaan"). Rechts
    // uitgelijnd, net als de "Zoeken"-knop bij de basisfoto hierboven.
    const submitRow = document.createElement('div');
    submitRow.className = 'shop-save-row';
    submitRow.appendChild(submitBtn);
    panel.appendChild(submitRow);
    panel.appendChild(status);

    if (isEdit) {
      const deleteBtn = document.createElement('button');
      deleteBtn.type = 'button';
      deleteBtn.className = 'shop-edit-remove-all';
      deleteBtn.textContent = 'Dit artikel volledig verwijderen';
      deleteBtn.addEventListener('click', () => deleteShopProduct(product));
      panel.appendChild(deleteBtn);
    }
  }

  // ========== 9. Rubrieken en prijsvelden beheren ==========

  // Maakt het vakje om een nieuw artikel te maken.
  function buildNewProductTile() {
    const tile = document.createElement('button');
    tile.type = 'button';
    tile.className = 'album-card album-card-new';
    const plus = document.createElement('span');
    plus.className = 'album-card-new-icon';
    plus.textContent = '+';
    const label = document.createElement('span');
    label.className = 'album-name';
    label.textContent = 'Nieuw artikel';
    tile.appendChild(plus);
    tile.appendChild(label);
    tile.addEventListener('click', () => openShopProductModal());
    if (shopAdminTiles) shopAdminTiles.appendChild(tile);
  }

  // Maakt het vakje om de rubrieken te beheren.
  function buildCategoriesTile() {
    const tile = document.createElement('button');
    tile.type = 'button';
    tile.className = 'album-card album-card-new';
    const icon = document.createElement('span');
    icon.className = 'album-card-new-icon';
    icon.textContent = '⚙';
    const label = document.createElement('span');
    label.className = 'album-name';
    label.textContent = 'Rubrieken beheren';
    tile.appendChild(icon);
    tile.appendChild(label);
    tile.addEventListener('click', () => openCategoriesModal());
    if (shopAdminTiles) shopAdminTiles.appendChild(tile);
  }

  // Een nieuwe rubriek komt achteraan te staan.
  function nextCategorySortOrder() {
    return categories.reduce((max, c) => Math.max(max, c.sort_order + 1), 0);
  }

  // Venster met alle rubrieken.
  function openCategoriesModal() {
    const { panel } = buildModal('Rubrieken beheren');

    const orderHint = document.createElement('p');
    orderHint.className = 'admin-status';
    orderHint.textContent = 'Versleep een rubriek om de volgorde in de shop te wijzigen. De Specials blijven altijd onderaan.';
    panel.appendChild(orderHint);

    const list = document.createElement('div');
    list.className = 'shop-category-fields-list';
    panel.appendChild(list);

    let dragCategoryId = null;
    let savingOrder = false;

    // Bewaart de nieuwe volgorde na het verslepen van een rubriek.
    async function reorderCategories(draggedId, targetId) {
      if (savingOrder) return;
      const fromIndex = categories.findIndex((c) => c.id === draggedId);
      const toIndex = categories.findIndex((c) => c.id === targetId);
      if (fromIndex === -1 || toIndex === -1) return;

      const previous = categories.map((c) => ({ category: c, sort_order: c.sort_order }));
      const [moved] = categories.splice(fromIndex, 1);
      categories.splice(toIndex, 0, moved);
      categories.forEach((c, index) => { c.sort_order = index; });
      renderCategoriesList();
      buildAll();

      savingOrder = true;
      try {
        const results = await Promise.all(categories.map((c) =>
          supabaseClient.from('shop_categories').update({ sort_order: c.sort_order }).eq('id', c.id)
        ));
        const failed = results.find((r) => r.error);
        if (failed) throw failed.error;
      } catch (err) {
        console.error('AstroRaf: volgorde van rubrieken opslaan mislukt', err);
        categories = previous.map(({ category, sort_order }) => Object.assign(category, { sort_order }));
        renderCategoriesList();
        buildAll();
        window.alert(`Volgorde opslaan mislukt: ${err.message || err}`);
      } finally {
        savingOrder = false;
      }
    }

    // Toont de lijst met rubrieken.
    function renderCategoriesList() {
      list.innerHTML = '';
      categories.forEach((category) => {
        const row = document.createElement('div');
        row.className = 'shop-category-field-row';
        row.draggable = true;

        const handle = document.createElement('span');
        handle.className = 'shop-category-field-handle';
        handle.setAttribute('aria-label', 'Verslepen om volgorde te wijzigen');
        handle.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="6" r="1.4"/><circle cx="15" cy="6" r="1.4"/><circle cx="9" cy="12" r="1.4"/><circle cx="15" cy="12" r="1.4"/><circle cx="9" cy="18" r="1.4"/><circle cx="15" cy="18" r="1.4"/></svg>';
        row.appendChild(handle);

        row.addEventListener('dragstart', () => {
          dragCategoryId = category.id;
          row.classList.add('is-dragging');
        });
        row.addEventListener('dragend', () => {
          dragCategoryId = null;
          row.classList.remove('is-dragging');
        });
        row.addEventListener('dragover', (e) => {
          e.preventDefault();
          if (dragCategoryId && dragCategoryId !== category.id) row.classList.add('is-drag-over');
        });
        row.addEventListener('dragleave', () => row.classList.remove('is-drag-over'));
        row.addEventListener('drop', (e) => {
          e.preventDefault();
          row.classList.remove('is-drag-over');
          if (dragCategoryId && dragCategoryId !== category.id) reorderCategories(dragCategoryId, category.id);
          dragCategoryId = null;
        });

        const label = document.createElement('span');
        label.className = 'shop-category-field-label';
        label.textContent = category.name_nl;
        row.appendChild(label);

        const fieldsBtn = document.createElement('button');
        fieldsBtn.type = 'button';
        fieldsBtn.className = 'checkout-submit shop-manage-fields-inline-btn';
        fieldsBtn.textContent = 'Velden beheren';
        fieldsBtn.addEventListener('click', () => openCategoryFieldsModal(category));
        row.appendChild(fieldsBtn);

        const removeBtn = document.createElement('button');
        removeBtn.type = 'button';
        removeBtn.className = 'shop-category-field-remove';
        removeBtn.title = 'Rubriek verwijderen';
        removeBtn.setAttribute('aria-label', `Rubriek "${category.name_nl}" verwijderen`);
        removeBtn.innerHTML = trashSvg();
        removeBtn.addEventListener('click', async () => {
          removeBtn.disabled = true;
          if (await deleteCategory(category)) renderCategoriesList();
          else removeBtn.disabled = false;
        });
        row.appendChild(removeBtn);

        list.appendChild(row);
      });
    }
    renderCategoriesList();

    const form = document.createElement('form');
    form.className = 'checkout-form';

    const newNameInputs = {};
    [['name_nl', 'Rubrieknaam (NL)', true], ['name_en', 'Rubrieknaam (EN)', false], ['name_fr', 'Rubrieknaam (FR)', false], ['name_de', 'Rubrieknaam (DE)', false]]
      .forEach(([key, labelText, required]) => {
        const field = document.createElement('label');
        field.className = 'form-field';
        const span = document.createElement('span');
        span.textContent = labelText;
        const input = document.createElement('input');
        input.type = 'text';
        input.maxLength = 60;
        if (required) input.required = true;
        field.appendChild(span);
        field.appendChild(input);
        form.appendChild(field);
        newNameInputs[key] = input;
      });

    const addBtn = document.createElement('button');
    addBtn.type = 'submit';
    addBtn.className = 'checkout-submit';
    addBtn.textContent = 'Nieuwe rubriek aanmaken';
    form.appendChild(addBtn);

    const status = document.createElement('p');
    status.className = 'admin-status';
    form.appendChild(status);

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      addBtn.disabled = true;
      try {
        const nameNl = newNameInputs.name_nl.value.trim();
        if (!nameNl) { status.textContent = 'Vul een rubrieknaam in.'; addBtn.disabled = false; return; }
        const { data: { session } } = await supabaseClient.auth.getSession();
        const { data: newCategory, error } = await supabaseClient
          .from('shop_categories')
          .insert({
            slug: slugify(nameNl),
            sort_order: nextCategorySortOrder(),
            name_nl: nameNl,
            name_en: newNameInputs.name_en.value.trim() || null,
            name_fr: newNameInputs.name_fr.value.trim() || null,
            name_de: newNameInputs.name_de.value.trim() || null,
            created_by: session ? session.user.email : null,
          })
          .select()
          .single();
        if (error) throw error;
        categories.push(newCategory);
        Object.values(newNameInputs).forEach((input) => { input.value = ''; });
        renderCategoriesList();
        status.textContent = 'Rubriek aangemaakt.';
      } catch (err) {
        console.error('AstroRaf: rubriek aanmaken mislukt', err);
        status.textContent = `Mislukt: ${err.message || err}`;
      } finally {
        addBtn.disabled = false;
      }
    });

    panel.appendChild(form);
  }

  // Wist een lege rubriek, na bevestiging. Geeft true als ze weg is.
  // De database wist anders alle artikels van de rubriek mee, dus kijken we eerst
  // in de database zelf na of ze echt leeg is.
  async function deleteCategory(category) {
    try {
      const { data: products, error: productsError } = await supabaseClient
        .from('shop_products')
        .select('title_nl,product_number')
        .eq('category_id', category.id);
      if (productsError) throw productsError;
      if (products.length) {
        const names = products.map((p) => `- ${p.title_nl || 'Zonder titel'} (nr. ${p.product_number})`).join('\n');
        window.alert(`In "${category.name_nl}" zitten nog artikels:\n\n${names}\n\nGeef ze eerst een andere rubriek (via "Artikel bewerken") of verwijder ze. Daarna kan je de rubriek verwijderen.`);
        return false;
      }
      if (!window.confirm(`Rubriek "${category.name_nl}" verwijderen? De prijsvelden van deze rubriek gaan mee verloren. Dit kan niet ongedaan gemaakt worden.`)) return false;

      const { data: removed, error } = await supabaseClient.from('shop_categories').delete().eq('id', category.id).select('id');
      if (error) throw error;
      if (!removed.length) throw new Error('de database heeft niets verwijderd. Ben je nog ingelogd?');
      categories = categories.filter((c) => c.id !== category.id);
      delete categoryFieldsById[category.id];
      delete productsByCategory[category.id];
      buildAll();
      return true;
    } catch (err) {
      console.error('AstroRaf: rubriek verwijderen mislukt', err);
      window.alert(`Mislukt: ${err.message || err}`);
      return false;
    }
  }

  // Venster met productietijd, prijsvelden en toeslagen van één rubriek.
  function openCategoryFieldsModal(category, onFieldsChanged) {
    const { panel } = buildModal(`Prijsvelden "${category.name_nl}"`);

    // Productietijd van de rubriek (bv. "3 weken") -- dezelfde velden als in
    // het artikelformulier (renderLeadTimeInputs), maar hier met een eigen
    // opslaan-knop, zodat je de standaardwaarde ook kan wijzigen zonder een
    // artikel te moeten aanmaken/bewerken.
    const leadTimeHeading = document.createElement('p');
    leadTimeHeading.className = 'admin-status';
    leadTimeHeading.textContent = 'Productietijd bij 0 voorraad (optioneel, leeg = geen melding):';
    panel.appendChild(leadTimeHeading);

    const leadTimeForm = document.createElement('form');
    leadTimeForm.className = 'checkout-form';
    const leadTimeInputs = {};
    [['lead_time_nl', 'Productietijd (NL)'], ['lead_time_en', 'Productietijd (EN)'], ['lead_time_fr', 'Productietijd (FR)'], ['lead_time_de', 'Productietijd (DE)']]
      .forEach(([key, labelText]) => {
        const field = document.createElement('label');
        field.className = 'form-field';
        const span = document.createElement('span');
        span.textContent = labelText;
        const input = document.createElement('input');
        input.type = 'text';
        input.maxLength = 40;
        input.placeholder = key === 'lead_time_nl' ? 'bv. 3 weken' : '';
        input.value = category[key] || '';
        field.append(span, input);
        leadTimeForm.appendChild(field);
        leadTimeInputs[key] = input;
      });

    const leadTimeSaveBtn = document.createElement('button');
    leadTimeSaveBtn.type = 'submit';
    leadTimeSaveBtn.className = 'checkout-submit';
    leadTimeSaveBtn.textContent = 'Productietijd opslaan';
    leadTimeForm.appendChild(leadTimeSaveBtn);

    const leadTimeStatus = document.createElement('p');
    leadTimeStatus.className = 'admin-status';
    leadTimeForm.appendChild(leadTimeStatus);

    leadTimeForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      leadTimeSaveBtn.disabled = true;
      try {
        const updates = {};
        Object.keys(leadTimeInputs).forEach((key) => { updates[key] = leadTimeInputs[key].value.trim() || null; });
        const { error } = await supabaseClient.from('shop_categories').update(updates).eq('id', category.id);
        if (error) throw error;
        Object.assign(category, updates);
        if (onFieldsChanged) onFieldsChanged();
        leadTimeStatus.textContent = 'Opgeslagen.';
      } catch (err) {
        console.error('AstroRaf: productietijd opslaan mislukt', err);
        leadTimeStatus.textContent = `Mislukt: ${err.message || err}`;
      } finally {
        leadTimeSaveBtn.disabled = false;
      }
    });

    panel.appendChild(leadTimeForm);

    const fieldsHeading = document.createElement('p');
    fieldsHeading.className = 'admin-status';
    fieldsHeading.textContent = 'Prijsvelden:';
    panel.appendChild(fieldsHeading);

    const list = document.createElement('div');
    list.className = 'shop-category-fields-list';
    panel.appendChild(list);

    let dragFieldId = null;

    // Toont de lijst met velden.
    function renderList() {
      list.innerHTML = '';
      const fields = (categoryFieldsById[category.id] || []).slice().sort((a, b) => a.sort_order - b.sort_order);
      if (!fields.length) {
        const empty = document.createElement('p');
        empty.className = 'admin-status';
        empty.textContent = 'Nog geen verschillende prijsvelden — artikelen in deze rubriek gebruiken voorlopig hun vlakke prijs.';
        list.appendChild(empty);
      }
      fields.forEach((field) => {
        const row = document.createElement('div');
        row.className = 'shop-category-field-row';
        row.draggable = true;

        const handle = document.createElement('span');
        handle.className = 'shop-category-field-handle';
        handle.setAttribute('aria-label', 'Verslepen om volgorde te wijzigen');
        handle.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="6" r="1.4"/><circle cx="15" cy="6" r="1.4"/><circle cx="9" cy="12" r="1.4"/><circle cx="15" cy="12" r="1.4"/><circle cx="9" cy="18" r="1.4"/><circle cx="15" cy="18" r="1.4"/></svg>';
        row.appendChild(handle);

        const label = document.createElement('span');
        label.className = 'shop-category-field-label';
        label.textContent = field.field_type === 'surcharge'
          ? `${field.label} — ${formatEuro(field.price_cents)} (algemene kost, ${field.mandatory ? 'verplicht' : 'optioneel'})`
          : `${field.label} (variant, prijs per artikel)`;
        row.appendChild(label);

        const removeBtn = document.createElement('button');
        removeBtn.type = 'button';
        removeBtn.className = 'shop-category-field-remove';
        removeBtn.setAttribute('aria-label', 'Veld verwijderen');
        removeBtn.innerHTML = trashSvg();
        removeBtn.addEventListener('click', () => deleteCategoryField(field, () => { renderList(); if (onFieldsChanged) onFieldsChanged(); }));
        row.appendChild(removeBtn);

        row.addEventListener('dragstart', () => {
          dragFieldId = field.id;
          row.classList.add('is-dragging');
        });
        row.addEventListener('dragend', () => {
          row.classList.remove('is-dragging');
        });
        row.addEventListener('dragover', (e) => {
          e.preventDefault();
          if (dragFieldId && dragFieldId !== field.id) row.classList.add('is-drag-over');
        });
        row.addEventListener('dragleave', () => {
          row.classList.remove('is-drag-over');
        });
        row.addEventListener('drop', (e) => {
          e.preventDefault();
          row.classList.remove('is-drag-over');
          if (!dragFieldId || dragFieldId === field.id) return;
          reorderFields(dragFieldId, field.id);
          dragFieldId = null;
        });

        list.appendChild(row);
      });
    }
    renderList();

    // Bewaart de nieuwe volgorde na het verslepen van een veld.
    async function reorderFields(draggedId, targetId) {
      const fields = (categoryFieldsById[category.id] || []).slice().sort((a, b) => a.sort_order - b.sort_order);
      const fromIndex = fields.findIndex((f) => f.id === draggedId);
      const toIndex = fields.findIndex((f) => f.id === targetId);
      if (fromIndex === -1 || toIndex === -1) return;

      const [moved] = fields.splice(fromIndex, 1);
      fields.splice(toIndex, 0, moved);
      const reordered = fields.map((f, index) => ({ ...f, sort_order: index }));
      categoryFieldsById[category.id] = reordered;
      renderList();
      if (onFieldsChanged) onFieldsChanged();

      try {
        await Promise.all(reordered.map((f) =>
          supabaseClient.from('shop_category_fields').update({ sort_order: f.sort_order }).eq('id', f.id)
        ));
      } catch (err) {
        console.error('AstroRaf: volgorde opslaan mislukt', err);
        window.alert(`Mislukt: ${err.message || err}`);
      }
    }

    const form = document.createElement('form');
    form.className = 'checkout-form';

    const typeSelect = document.createElement('select');
    [['variant', 'Variant (bv. L/XL/XXL)'], ['surcharge', 'Algemene kost (bv. Transportkost)']]
      .forEach(([value, text]) => {
        const opt = document.createElement('option');
        opt.value = value;
        opt.textContent = text;
        typeSelect.appendChild(opt);
      });
    const typeField = document.createElement('label');
    typeField.className = 'form-field';
    const typeSpan = document.createElement('span');
    typeSpan.textContent = 'Type veld';
    typeField.append(typeSpan, typeSelect);
    form.appendChild(typeField);

    const labelInput = document.createElement('input');
    labelInput.type = 'text';
    labelInput.maxLength = 60;
    labelInput.required = true;
    const labelField = document.createElement('label');
    labelField.className = 'form-field';
    const labelSpan = document.createElement('span');
    labelSpan.textContent = 'Label';
    labelField.append(labelSpan, labelInput);
    form.appendChild(labelField);

    const surchargePriceInput = document.createElement('input');
    surchargePriceInput.type = 'text';
    surchargePriceInput.inputMode = 'decimal';
    surchargePriceInput.placeholder = '0,00';
    surchargePriceInput.value = '0,00';
    const surchargePriceField = document.createElement('label');
    surchargePriceField.className = 'form-field';
    surchargePriceField.hidden = true;
    const surchargePriceSpan = document.createElement('span');
    surchargePriceSpan.textContent = 'Prijs (€)';
    surchargePriceField.append(surchargePriceSpan, surchargePriceInput);
    form.appendChild(surchargePriceField);

    const mandatoryInput = document.createElement('input');
    mandatoryInput.type = 'checkbox';
    mandatoryInput.checked = true;
    const mandatoryField = document.createElement('label');
    mandatoryField.className = 'form-field shop-mandatory-field';
    mandatoryField.hidden = true;
    const mandatorySpan = document.createElement('span');
    mandatorySpan.textContent = 'Verplicht meerekenen (anders krijgt de klant een aanvinkvakje)';
    mandatoryField.append(mandatoryInput, mandatorySpan);
    form.appendChild(mandatoryField);

    typeSelect.addEventListener('change', () => {
      const isSurcharge = typeSelect.value === 'surcharge';
      surchargePriceField.hidden = !isSurcharge;
      mandatoryField.hidden = !isSurcharge;
    });

    const addBtn = document.createElement('button');
    addBtn.type = 'submit';
    addBtn.className = 'checkout-submit';
    addBtn.textContent = 'Veld toevoegen';
    form.appendChild(addBtn);

    const status = document.createElement('p');
    status.className = 'admin-status';
    form.appendChild(status);

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      addBtn.disabled = true;
      try {
        const label = labelInput.value.trim();
        if (!label) { status.textContent = 'Vul een label in.'; addBtn.disabled = false; return; }
        const existingCount = (categoryFieldsById[category.id] || []).length;
        const { data: { session } } = await supabaseClient.auth.getSession();
        const { data: newField, error } = await supabaseClient
          .from('shop_category_fields')
          .insert({
            category_id: category.id,
            field_type: typeSelect.value,
            label,
            price_cents: typeSelect.value === 'surcharge' ? eurosToCents(surchargePriceInput.value) : 0,
            mandatory: typeSelect.value === 'surcharge' ? mandatoryInput.checked : true,
            sort_order: existingCount,
            created_by: session ? session.user.email : null,
          })
          .select()
          .single();
        if (error) throw error;
        if (!categoryFieldsById[category.id]) categoryFieldsById[category.id] = [];
        categoryFieldsById[category.id].push(newField);
        labelInput.value = '';
        surchargePriceInput.value = '0,00';
        mandatoryInput.checked = true;
        renderList();
        if (onFieldsChanged) onFieldsChanged();
        status.textContent = 'Veld toegevoegd.';
      } catch (err) {
        console.error('AstroRaf: veld toevoegen mislukt', err);
        status.textContent = `Mislukt: ${err.message || err}`;
      } finally {
        addBtn.disabled = false;
      }
    });

    panel.appendChild(form);
  }

  // Wist een prijsveld, na bevestiging.
  async function deleteCategoryField(field, onDeleted) {
    if (!window.confirm(`Veld "${field.label}" verwijderen? Bijhorende artikelprijzen voor dit veld gaan mee verloren.`)) return;
    try {
      const { error } = await supabaseClient.from('shop_category_fields').delete().eq('id', field.id);
      if (error) throw error;
      categoryFieldsById[field.category_id] = (categoryFieldsById[field.category_id] || []).filter((f) => f.id !== field.id);
      if (onDeleted) onDeleted();
    } catch (err) {
      console.error('AstroRaf: veld verwijderen mislukt', err);
      window.alert(`Mislukt: ${err.message || err}`);
    }
  }

  // Toont de beheervakjes, enkel voor wie de shop mag bewerken.
  function buildAdminTiles() {
    if (!isEditor || !shopAdminTiles) return;
    buildNewProductTile();
    buildCategoriesTile();
  }

  // ========== 10. Starten en filteren ==========

  // Zoekt een artikel met zijn rubriek.
  function findProductById(id) {
    for (const catId of Object.keys(productsByCategory)) {
      const found = productsByCategory[catId].find((p) => p.id === id);
      if (found) return { product: found, category: categories.find((c) => c.id === catId) };
    }
    return null;
  }

  // Welke artikels horen bij deze foto?
  async function loadPhotoLinkedProductIds(photoId) {
    const { data, error } = await supabaseClient
      .from('shop_product_photo_links')
      .select('product_id')
      .eq('photo_id', photoId);
    if (error) { console.error('AstroRaf: foto-koppelingen opvragen mislukt', error); return []; }
    return (data || []).map((r) => r.product_id);
  }

  // Toont enkel deze artikels, met een link terug naar alles.
  function renderFiltered(productIds) {
    shopSections.innerHTML = '';
    const idSet = new Set(productIds);
    let anyProducts = false;

    const backLink = document.createElement('button');
    backLink.type = 'button';
    backLink.className = 'back-link shop-filter-back';
    backLink.innerHTML = '&larr; <span>Volledige shop</span>';
    backLink.addEventListener('click', () => {
      window.history.replaceState(null, '', 'shop.html');
      buildAll();
    });
    shopSections.appendChild(backLink);

    categories.forEach((category) => {
      const products = visibleProducts(category).filter((p) => idSet.has(p.id));
      if (!products.length) return;
      anyProducts = true;
      buildSection(() => categoryName(category), products.map((product) => ({ product, category })), true);
    });

    if (shopEmpty) shopEmpty.hidden = anyProducts;
  }

  // Kijkt naar het webadres: ?product=... opent een artikel, ?photo=... toont de artikels bij
  // een foto.
  async function applyQueryParamFilter() {
    const params = new URLSearchParams(window.location.search);
    const productId = params.get('product');
    const photoId = params.get('photo');

    buildAll();

    if (photoId) {
      const ids = await loadPhotoLinkedProductIds(photoId);
      renderFiltered(ids);
    }
    if (productId && !history.state?.product) {
      history.replaceState({ product: productId }, '');
      window.astrorafRecordStat('product', productId);
    }
    showHistoryState(history.state);
  }

  // Na een betaalde bestelling (zie cart.js, handleOrderReturn) roept dit de
  // shopgegevens opnieuw op -- de voorraad/stock-badges staan anders nog op
  // de waarde van bij het laden van de pagina (ruim vóór de webhook de
  // voorraad al kon aftrekken) tot een handmatige herlaad.
  async function refreshShopData() {
    try {
      await loadData();
      if (currentProduct) {
        const found = findProductById(currentProduct.id);
        if (found && hasPhoto(found.product)) openProductDetail(found.product, found.category, productImageUrls(found.product));
      } else {
        buildAll();
      }
      window.astrorafShopPricing = { categoryFields: categoryFieldsById };
    } catch (e) {
      console.error('AstroRaf: shopgegevens herladen mislukt', e);
    }
  }
  window.astrorafShopRefresh = refreshShopData;

  try {
    isEditor = window.astrorafCanEditHere(await checkIsEditor());
    await Promise.all([loadData(), loadLikeCounts()]);
    buildAdminTiles();
    await applyQueryParamFilter();
    window.astrorafShopPricing = { categoryFields: categoryFieldsById };
  } catch (e) {
    console.error('AstroRaf: failed to load shop data', e);
  }

  document.addEventListener('astroraf-lang-changed', applyLanguage);
})();

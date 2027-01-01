// Het winkelmandje en het venster "Bestelling afronden".
// Het mandje wordt bewaard in de browser van de bezoeker (localStorage). De prijzen
// hier zijn enkel om te tonen: api/checkout/create-payment.js rekent alles
// opnieuw uit met de prijzen uit de database.
const materialNames = {
  nl: { mat: 'Mat', glans: 'Glans' },
  en: { mat: 'Matte', glans: 'Glossy' },
  fr: { mat: 'Mat', glans: 'Brillant' },
  de: { mat: 'Matt', glans: 'Glänzend' },
};

// ========== Hulpjes ==========

// Bedrag in cent als tekst, bv. 1250 wordt €12,50.
function formatEuro(cents) {
  return `€${(cents / 100).toFixed(2).replace('.', ',')}`;
}

const CART_KEY = 'astroraf-cart';

// ========== Het mandje bewaren en tonen ==========

// Leest het mandje uit de browser (leeg als er niets of iets ongeldigs staat).
function loadCart() {
  try {
    const raw = localStorage.getItem(CART_KEY);
    const cart = raw ? JSON.parse(raw) : [];
    return Array.isArray(cart) ? cart : [];
  } catch (e) {
    return [];
  }
}

// Bewaart het mandje in de browser.
function saveCart(cart) {
  localStorage.setItem(CART_KEY, JSON.stringify(cart));
}

// Zet het mandje net onder de balk bovenaan, ook als die hoger wordt op een gsm.
function positionCartWidget() {
  const header = document.querySelector('.site-header');
  const widget = document.getElementById('cartWidget');
  if (!header || !widget) return;
  widget.style.top = header.offsetHeight + 'px';
}

window.addEventListener('resize', positionCartWidget);
window.addEventListener('load', positionCartWidget);

document.addEventListener('DOMContentLoaded', () => {
  positionCartWidget();

  /* ---------- Cart ---------- */
  const cartToggle = document.getElementById('cartToggle');
  const cartPanel = document.getElementById('cartPanel');
  const cartItems = document.getElementById('cartItems');
  const cartEmpty = document.getElementById('cartEmpty');
  const cartCount = document.getElementById('cartCount');
  const checkoutBtns = document.querySelectorAll('.checkout-btn');
  const checkoutModal = document.getElementById('checkoutModal');
  const checkoutSummary = document.getElementById('checkoutSummary');
  const checkoutForm = document.getElementById('checkoutForm');
  const checkoutMethods = document.getElementById('checkoutMethods');
  const checkoutSubmitBtn = document.getElementById('checkoutSubmitBtn');
  const checkoutStatusMessage = document.getElementById('checkoutStatusMessage');
  const shopOrderStatusModal = document.getElementById('shopOrderStatusModal');
  const shopOrderStatus = document.getElementById('shopOrderStatus');

  let selectedMethod = null;
  let donationOnly = 0; // bedrag in cent als er enkel gedoneerd wordt

  // De gekozen taal: nl, en, fr of de.
  function currentLang() {
    return localStorage.getItem('astroraf-lang') || 'nl';
  }

  // Zoekt een tekst op in de gekozen taal (zie js/algemeen/i18n.js).
  function t(key) {
    const dict = (typeof translations !== 'undefined' && translations[currentLang()]) || {};
    return dict[key] || '';
  }

  // Naam van het materiaal in de gekozen taal.
  function materialLabel(material) {
    const dict = materialNames[currentLang()] || materialNames.nl;
    return dict[material] || material;
  }

  // Een donatie staat als één regel in het winkelmandje, zonder aantal.
  const isDonation = (item) => item.type === 'donation';
  // Bedrag van de donatie in het mandje, of 0.
  const donationCents = (cart) => cart.find(isDonation)?.amountCents || 0;

  // Omschrijving van één regel in het mandje, bv. "Poster — A3 — Mat".
  function cartItemLine(item, separator) {
    if (isDonation(item)) return `${t('donation_cart_item')}${separator}${formatEuro(item.amountCents)}`;
    const parts = [item.label, item.categoryLabel];
    if (item.fieldLabel) parts.push(item.fieldLabel);
    if (item.material) parts.push(materialLabel(item.material));
    return parts.filter(Boolean).join(separator);
  }

  // Tekent het mandje opnieuw: aantal, regels, knoppen en totaal.
  function renderCart() {
    const cart = loadCart();
    const total = cart.reduce((sum, item) => sum + item.qty, 0);

    if (cartCount) {
      cartCount.textContent = String(total);
      cartCount.hidden = total === 0;
    }

    if (!cartItems || !cartEmpty) return;

    cartItems.innerHTML = '';
    cartEmpty.hidden = cart.length > 0;
    checkoutBtns.forEach((btn) => { btn.hidden = cart.length === 0; });

    cart.forEach((item) => {
      const row = document.createElement('div');
      row.className = 'cart-item';

      const img = document.createElement('img');
      img.src = item.image;
      img.alt = '';
      img.classList.toggle('is-whole', isDonation(item));

      const info = document.createElement('div');

      const materialEl = document.createElement('div');
      materialEl.className = 'cart-item-material';
      materialEl.textContent = cartItemLine(item, ' · ');

      const qtyRow = document.createElement('div');
      qtyRow.className = 'cart-item-qty';

      const decreaseBtn = document.createElement('button');
      decreaseBtn.type = 'button';
      decreaseBtn.setAttribute('aria-label', '-');
      decreaseBtn.textContent = '−';
      decreaseBtn.addEventListener('click', () => changeQty(item.id, -1));

      const qtyLabel = document.createElement('span');
      qtyLabel.textContent = String(item.qty);

      const increaseBtn = document.createElement('button');
      increaseBtn.type = 'button';
      increaseBtn.setAttribute('aria-label', '+');
      increaseBtn.textContent = '+';
      increaseBtn.addEventListener('click', () => changeQty(item.id, 1));

      qtyRow.append(decreaseBtn, qtyLabel, increaseBtn);
      info.append(materialEl);
      if (!isDonation(item)) info.append(qtyRow);

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'cart-item-remove';
      removeBtn.setAttribute('aria-label', 'Artikel verwijderen');
      removeBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2m2 0-.8 12.1a2 2 0 0 1-2 1.9H9.8a2 2 0 0 1-2-1.9L7 7"/></svg>';
      removeBtn.addEventListener('click', () => removeItem(item.id));

      row.append(img, info, removeBtn);
      cartItems.appendChild(row);
    });
  }

  // ========== Het mandje wijzigen ==========

  // Legt een artikel in het mandje, of verhoogt het aantal als het er al in ligt.
  function addToCart(item) {
    const cart = loadCart();
    const existing = cart.find((entry) => entry.id === item.id);
    if (existing) {
      existing.qty += item.qty;
      // Een optie die er nu bij gekozen is, geldt ook voor het artikel dat al in het mandje zat.
      existing.acceptedSurchargeFieldIds = [...new Set([
        ...(existing.acceptedSurchargeFieldIds || []), ...(item.acceptedSurchargeFieldIds || []),
      ])];
    } else {
      cart.push({ ...item });
    }
    saveCart(cart);
    renderCart();
  }

  // Meerdere donaties worden opgeteld. Geeft false als het te veel wordt.
  function addDonation(cents) {
    const cart = loadCart();
    const total = donationCents(cart) + cents;
    if (!(total >= 100 && total <= 100000)) return false;
    saveCart([...cart.filter((item) => !isDonation(item)), { id: 'donation', type: 'donation', amountCents: total, qty: 1, image: "foto's/Raket.png" }]);
    renderCart();
    return true;
  }

  // Haalt de donatie uit het mandje.
  function removeDonation() {
    saveCart(loadCart().filter((item) => !isDonation(item)));
    renderCart();
  }

  window.astrorafCart = { add: addToCart, addDonation, removeDonation, donateNow: showCheckout };

  // Verhoogt of verlaagt het aantal van een artikel. Bij 0 verdwijnt het.
  function changeQty(id, delta) {
    let cart = loadCart();
    const item = cart.find((entry) => entry.id === id);
    if (!item) return;
    item.qty += delta;
    if (item.qty <= 0) {
      cart = cart.filter((entry) => entry.id !== id);
    }
    saveCart(cart);
    renderCart();
  }

  // Haalt een artikel volledig uit het mandje.
  function removeItem(id) {
    const cart = loadCart().filter((entry) => entry.id !== id);
    saveCart(cart);
    renderCart();
  }

  // Verplichte algemene kosten komen altijd bij. Optionele kosten (bv.
  // Verzendkosten als afhaling ook kan) tellen enkel mee als minstens één
  // item van die rubriek in het winkelmandje ze aanvaard heeft op de
  // productpagina.
  function categorySurchargeCentsFor(categoryId, cart) {
    const fields = window.astrorafShopPricing?.categoryFields?.[categoryId] || [];
    const itemsInCategory = cart.filter((item) => item.categoryId === categoryId);
    return fields.filter((f) => f.field_type === 'surcharge').reduce((sum, f) => {
      const accepted = f.mandatory || itemsInCategory.some((item) =>
        (item.acceptedSurchargeFieldIds || []).includes(f.id));
      return sum + (accepted ? (f.price_cents || 0) : 0);
    }, 0);
  }

  // Weergave-only: dezelfde "duurste rubriek wint, geen dubbele verzending"-
  // logica als api/checkout/create-payment.js server-side toepast. De server
  // herberekent dit gezaghebbend uit de database en vertrouwt dit
  // cliëntgetal nooit.
  function totalSurchargeCents(cart) {
    const categoryIds = [...new Set(cart.map((item) => item.categoryId).filter(Boolean))];
    return categoryIds.reduce((max, id) => Math.max(max, categorySurchargeCentsFor(id, cart)), 0);
  }

  // ========== Venster "Bestelling afronden" ==========

  // Maakt een regel met een bedrag in het overzicht (subtotaal, toeslag, totaal).
  function totalsRow(label, cents, strong) {
    const row = document.createElement('div');
    row.className = 'checkout-summary-item';
    const text = document.createElement('span');
    text.innerHTML = strong ? `<strong>${label}: ${formatEuro(cents)}</strong>` : `${label}: ${formatEuro(cents)}`;
    row.appendChild(text);
    return row;
  }

  // Toont het overzicht van de bestelling met alle bedragen.
  function renderCheckoutSummary() {
    if (!checkoutSummary) return;
    checkoutSummary.innerHTML = '';

    const cart = loadCart();
    cart.forEach((item) => {
      const row = document.createElement('div');
      row.className = 'checkout-summary-item';

      const img = document.createElement('img');
      img.src = item.image;
      img.alt = '';
      img.classList.toggle('is-whole', isDonation(item));

      const text = document.createElement('span');
      const lineTotal = (item.unitPriceCents || 0) * item.qty;
      text.textContent = isDonation(item) ? cartItemLine(item, ' — ') : `${cartItemLine(item, ' — ')} × ${item.qty} — ${formatEuro(lineTotal)}`;

      row.append(img, text);
      checkoutSummary.appendChild(row);
    });

    const subtotal = cart.reduce((sum, item) => sum + (item.unitPriceCents || 0) * item.qty, 0);
    const surcharge = totalSurchargeCents(cart);
    checkoutSummary.appendChild(totalsRow(t('checkout_summary_subtotal'), subtotal, false));
    checkoutSummary.appendChild(totalsRow(t('checkout_summary_shipping'), surcharge, false));
    checkoutSummary.appendChild(totalsRow(t('checkout_summary_total'), subtotal + surcharge + donationCents(cart), true));
  }

  // Haalt de betaalmethodes op die in Mollie aan staan en toont ze als knoppen.
  async function loadCheckoutMethods() {
    if (!checkoutMethods) return;
    selectedMethod = null;
    if (checkoutSubmitBtn) checkoutSubmitBtn.disabled = true;
    checkoutMethods.innerHTML = `<span class="admin-status">...</span>`;

    try {
      const res = await fetch(`/api/checkout/methods?lang=${currentLang()}`);
      const body = await res.json();
      checkoutMethods.innerHTML = '';
      (body.methods || []).forEach((method) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'material-btn checkout-method-btn';
        if (method.icon) {
          const icon = document.createElement('img');
          icon.src = method.icon;
          icon.alt = '';
          btn.appendChild(icon);
        }
        btn.appendChild(document.createTextNode(method.label));
        btn.addEventListener('click', () => {
          checkoutMethods.querySelectorAll('.checkout-method-btn').forEach((b) => b.classList.remove('is-active'));
          btn.classList.add('is-active');
          selectedMethod = method.id;
          if (checkoutSubmitBtn) checkoutSubmitBtn.disabled = false;
        });
        checkoutMethods.appendChild(btn);
      });
      if (!body.methods?.length) {
        checkoutMethods.innerHTML = `<span class="admin-status">${t('checkout_order_failed')}</span>`;
      }
    } catch (e) {
      console.error('AstroRaf: betaalmethodes laden mislukt', e);
      checkoutMethods.innerHTML = `<span class="admin-status">${t('checkout_order_failed')}</span>`;
    }
  }

  // Toont een melding onder de titel van het venster; fouten in het rood.
  function showCheckoutStatus(message, isError = true) {
    if (!checkoutStatusMessage) return;
    checkoutStatusMessage.hidden = !message;
    checkoutStatusMessage.textContent = message || '';
    checkoutStatusMessage.classList.toggle('is-error', Boolean(message) && isError);
    // De melding staat onder de titel: daarheen scrollen als je onderaan op de knop klikte.
    if (message) checkoutStatusMessage.closest('.modal-panel').scrollTop = 0;
  }

  // Het starten van een betaling duurt even: toon meteen dat de klik gelukt is.
  function setPaying(paying) {
    checkoutSubmitBtn.disabled = paying || !selectedMethod;
    checkoutSubmitBtn.classList.toggle('is-busy', paying);
    checkoutSubmitBtn.setAttribute('aria-busy', String(paying));
    checkoutSubmitBtn.dataset.i18n = paying ? 'checkout_busy' : 'checkout_submit';
    checkoutSubmitBtn.textContent = t(checkoutSubmitBtn.dataset.i18n);
  }

  // Onthoudt in deze browser de voornaam voor de show na de betaling (zie donation.js).
  function rememberShow(name) {
    sessionStorage.setItem('astroraf-donation-show', JSON.stringify({ name }));
  }

  // De server geeft `detail` enkel op de testversie mee.
  function paymentError(body) {
    const err = new Error(body.error || 'onbekende fout');
    if (body.detail) {
      err.detail = body.detail.includes('shop_donations')
        ? `Testversie: de tabel voor donaties ontbreekt. Voer SQL 30 uit in Supabase. (${body.detail})`
        : `Testversie: ${body.detail}`;
    }
    return err;
  }
  // Tekst bij een mislukte betaling, met de reden van de server erbij als die er is.
  const failText = (err) => [t('checkout_order_failed'), err.detail].filter(Boolean).join(' ');

  // Zonder artikelen (knop "Direct doneren", of enkel een donatie in het mandje)
  // zijn naam en adres niet nodig: dan vraagt het venster enkel de betaalmethode.
  function showCheckout(cents) {
    if (!checkoutModal) return;
    donationOnly = cents;
    const customer = document.getElementById('checkoutCustomer');
    customer.hidden = Boolean(cents);
    customer.disabled = Boolean(cents);
    const title = document.getElementById('checkoutTitle');
    title.dataset.i18n = cents ? 'donation_cart_item' : 'checkout_title';
    title.textContent = t(title.dataset.i18n);
    if (cents) checkoutSummary.replaceChildren(totalsRow(t('checkout_summary_total'), cents, true));
    else renderCheckoutSummary();
    showCheckoutStatus('');
    loadCheckoutMethods();
    checkoutModal.hidden = false;
  }

  // Opent het betaalvenster. Ligt er enkel een donatie in het mandje, dan zonder naam en adres.
  function openCheckoutModal() {
    const cart = loadCart();
    showCheckout(cart.length && cart.every(isDonation) ? donationCents(cart) : 0);
  }

  // Sluit het betaalvenster.
  function closeCheckoutModal() {
    if (checkoutModal) checkoutModal.hidden = true;
  }

  checkoutBtns.forEach((btn) => {
    btn.addEventListener('click', openCheckoutModal);
  });

  if (checkoutModal) {
    checkoutModal.querySelectorAll('[data-modal-close]').forEach((el) => {
      el.addEventListener('click', closeCheckoutModal);
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !checkoutModal.hidden) closeCheckoutModal();
    });
  }

  if (shopOrderStatusModal) {
    shopOrderStatusModal.querySelectorAll('[data-order-status-close]').forEach((el) => {
      el.addEventListener('click', () => { shopOrderStatusModal.hidden = true; });
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !shopOrderStatusModal.hidden) shopOrderStatusModal.hidden = true;
    });
  }

  if (checkoutForm) {
    checkoutForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!selectedMethod) return;

      const data = new FormData(checkoutForm);
      const customer = {
        name: data.get('name') || '',
        email: data.get('email') || '',
        address: data.get('address') || '',
        notes: data.get('notes') || '',
      };
      const cart = loadCart();
      const items = cart.filter((item) => !isDonation(item)).map(({ productId, fieldId, material, qty, acceptedSurchargeFieldIds }) => ({
        productId, fieldId, material, qty, acceptedSurchargeFieldIds: acceptedSurchargeFieldIds || [],
      }));

      setPaying(true);
      showCheckoutStatus('');

      try {
        const order = { customer, method: selectedMethod, lang: currentLang(), items, donationCents: donationCents(cart) };
        const donation = { amountCents: donationOnly, method: selectedMethod, lang: currentLang() };
        const res = await fetch(donationOnly ? '/api/checkout/donation' : '/api/checkout/create-payment', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(donationOnly ? donation : order),
        });
        const body = await res.json();
        if (!res.ok || !body.checkoutUrl) throw paymentError(body);
        if (!donationOnly && donationCents(cart)) rememberShow(customer.name.trim().split(/\s+/)[0].slice(0, 14));
        window.location.href = body.checkoutUrl;
      } catch (err) {
        console.error('AstroRaf: betaling starten mislukt', err);
        showCheckoutStatus(failText(err));
        setPaying(false);
      }
    });
    // Wie bij Mollie op "terug" drukt, kan de knop opnieuw gebruiken.
    window.addEventListener('pageshow', (e) => {
      if (e.persisted) setPaying(false);
    });
  }

  // ========== Terug van de betaalpagina ==========

  // Na Mollie komt de klant terug met ?order=... in het adres: hier tonen we of het gelukt is.
  async function handleOrderReturn() {
    const orderId = new URLSearchParams(window.location.search).get('order');
    if (!orderId || !shopOrderStatus || !shopOrderStatusModal) return;

    shopOrderStatusModal.hidden = false;
    shopOrderStatus.textContent = t('checkout_order_confirming');

    const deadline = Date.now() + 15000;
    for (;;) {
      let status;
      try {
        const res = await fetch(`/api/checkout/order-status?order=${encodeURIComponent(orderId)}`);
        const body = await res.json();
        status = body.status;
      } catch (e) {
        console.error('AstroRaf: bestelstatus opvragen mislukt', e);
        break;
      }

      if (status === 'paid') {
        saveCart([]);
        renderCart();
        shopOrderStatus.textContent = t('checkout_order_success');
        history.replaceState(null, '', window.location.pathname);
        // Voorraad is intussen door de webhook afgetrokken -- shop.js'
        // gegevens herladen zodat de juiste aantallen zonder handmatige
        // paginaherlaad verschijnen.
        window.astrorafShopRefresh?.();
        return;
      }
      if (status === 'failed' || status === 'canceled' || status === 'expired') {
        shopOrderStatusModal.hidden = true;
        history.replaceState(null, '', window.location.pathname);
        openCheckoutModal();
        showCheckoutStatus(t('checkout_order_failed'));
        return;
      }
      if (Date.now() > deadline) break;
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }

    // Nooit de order=-parameter laten hangen na een timeout/netwerkfout --
    // anders herstart elke page reload (bv. na het opslaan van een artikel)
    // deze bevestigingsmelding opnieuw, voor een bestelling die allang niet
    // meer relevant is.
    history.replaceState(null, '', window.location.pathname);
    shopOrderStatus.textContent = t('checkout_order_confirming');
  }

  if (cartToggle && cartPanel) {
    cartToggle.addEventListener('click', () => {
      const willOpen = cartPanel.hidden;
      cartPanel.hidden = !willOpen;
      cartToggle.classList.toggle('active', willOpen);
      cartToggle.setAttribute('aria-expanded', String(willOpen));
    });

    document.addEventListener('click', (e) => {
      if (cartPanel.hidden) return;
      const path = e.composedPath ? e.composedPath() : [e.target];
      const staysOpen = path.includes(cartPanel) || path.includes(cartToggle) ||
        path.some((el) => el.classList && el.classList.contains('shop-detail'));
      if (!staysOpen) {
        cartPanel.hidden = true;
        cartToggle.classList.remove('active');
        cartToggle.setAttribute('aria-expanded', 'false');
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !cartPanel.hidden) {
        cartPanel.hidden = true;
        cartToggle.classList.remove('active');
        cartToggle.setAttribute('aria-expanded', 'false');
      }
    });
  }

  document.addEventListener('astroraf-lang-changed', renderCart);
  // Wie bij Mollie op "terug" drukt, kan opnieuw afrekenen.
  window.addEventListener('pageshow', () => checkoutBtns.forEach((btn) => { btn.disabled = false; }));

  renderCart();
  handleOrderReturn();
});

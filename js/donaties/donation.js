// Donaties in de shop: een levensbalk in de vorm van een akker. Hoe meer er
// gedoneerd is, hoe verder de akker groen kleurt en hoe verder de raket vliegt.
// Bij het doel landt ze. Daarna vertrekt ze naar de volgende plaats (zie
// donation-world.js), die telkens evenveel kost als het doel. De bezoeker kan
// altijd terugscrollen tot aan de boerderij.
document.addEventListener('DOMContentLoaded', async () => {
  const card = document.getElementById('donation');
  const scene = document.getElementById('donationScene');
  const rocket = document.getElementById('donationRocket');
  const crop = document.getElementById('donationCrop');
  const bar = document.getElementById('donationBar');
  const tiltBox = document.getElementById('donationTilt');
  const view = document.getElementById('donationView'); // het stuk dat scrolt
  const world = document.getElementById('donationWorld');
  const farmBox = document.getElementById('donationFarm');
  const places = document.getElementById('donationPlaces');
  const signs = document.getElementById('donationSigns');
  const dim = document.getElementById('donationDim');
  const placeText = document.getElementById('donationPlace');
  const nextText = document.getElementById('donationNext');
  const thanks = document.getElementById('donationThanks');
  const soundBtn = document.getElementById('donationSound');
  const amountText = document.getElementById('donationAmount');
  const status = document.getElementById('donationStatus');
  const form = document.getElementById('donationForm');
  const customInput = document.getElementById('donationCustom');
  const editBtn = document.getElementById('donationGoalEdit');

  const { WIDTH: PLACE_WIDTH, COUNT: PLACE_COUNT, drawPlace } = window.astrorafWorld;
  // Meteen lezen: cart.js haalt de bestelling straks uit het adres.
  const returnParams = new URLSearchParams(window.location.search);
  const returnId = returnParams.get('donation');
  const SEEN_KEY = 'astroraf-donation-seen';
  // De show is enkel voor de koper: ze staat alleen in de browser waarin betaald
  // werd, en pas nadat de server de betaling bevestigd heeft.
  const PENDING_KEY = 'astroraf-donation-pending'; // betaling die nog bevestigd moet worden
  const SHOW_KEY = 'astroraf-my-show'; // de laatste show van deze koper
  // De testversie onthoudt haar eigen stand in deze browser: testklikken en
  // testbetalingen tellen niet mee in de echte stand.
  const TEST_KEY = 'astroraf-donation-test-total';
  const againBtn = document.getElementById('donationShowAgain');
  // Leest iets uit de browser.
  const read = (key) => JSON.parse(localStorage.getItem(key) || 'null');
  const isTestSite = window.location.hostname.endsWith('.vercel.app');
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let goalCents = 15000;
  let totalCents = 0; // de echte stand
  let shownCents = 0; // wat de balk nu toont
  let flight = 0; // nummer van de lopende vlucht; een nieuwe vlucht stopt de vorige
  let statusKey = null;
  let farm = window.astrorafFarm; // tekenstijl van het landschap
  let pose = null; // laatst getekende stand van de raket
  let growTrees = null; // laat de bomen groeien waar de raket al geweest is
  let ground = 0; // hoogte van de grond in het beeld (px)
  let farmWidth = 0;
  let stageCount = 1; // hoeveel plaatsen er te zien zijn, de boerderij inbegrepen

  // ========== Hulpjes ==========

  // De gekozen taal: nl, en, fr of de.
  function currentLang() {
    return localStorage.getItem('astroraf-lang') || 'nl';
  }

  // Zoekt een tekst op in de gekozen taal (zie js/algemeen/i18n.js).
  function t(key) {
    return (translations[currentLang()] || translations.nl)[key];
  }

  // Bedrag in de schrijfwijze van de gekozen taal.
  function euro(cents) {
    const locale = { nl: 'nl-BE', en: 'en-IE', fr: 'fr-BE', de: 'de-DE' }[currentLang()];
    return new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR', minimumFractionDigits: cents % 100 ? 2 : 0 })
      .format(cents / 100);
  }

  // Toont een melding onder de knoppen; "niet gelukt" in het rood.
  function setStatus(key) {
    statusKey = key;
    status.textContent = key ? t(key) : '';
    status.classList.toggle('is-error', key === 'donation_failed');
  }

  // Plaats waar de raket is (0 = boerderij) en hoe ver ze daar al geraakt is.
  // Op een doel staat ze nog aan het einde van de vorige plaats.
  function whereIs(cents) {
    const total = Math.max(0, cents);
    const place = Math.max(0, Math.ceil(total / goalCents - 1e-9) - 1);
    return { place, part: total / goalCents - place };
  }
  // Waar de raket vertrekt en landt: het begin van de akker en elk doel.
  const padAt = (index) => (index === 0 ? 42 : farmWidth + (index - 1) * PLACE_WIDTH - 42);
  // Hoe ver naar rechts staat de raket bij dit bedrag?
  const xAt = (cents) => {
    const { place, part } = whereIs(cents);
    return mix(padAt(place), padAt(place + 1), part);
  };
  // Naam van een plaats, bv. "Boerderij".
  const placeName = (index) => {
    const names = t('donation_places').split('|');
    return names[index] || `${names.at(-1)} ${index - names.length + 2}`;
  };
  // Waarde tussen a en b: 0 is a, 1 is b.
  const mix = (a, b, part) => a + (b - a) * part;
  // Laat een beweging zacht starten en stoppen.
  const smooth = (part) => part * part * (3 - 2 * part);
  // Deel van de vlucht tussen twee momenten, van 0 tot 1.
  const phase = (time, start, end) => smooth(Math.min(1, Math.max(0, (time - start) / (end - start))));
  // Staat de raket op een platform?
  const onGround = (part) => part <= 0 || part >= 1;
  const REST_TILT = 62; // schuine stand als de raket in de lucht wacht (graden)

  // Hoogte waarop de raket wacht, en het hoogste punt dat nog in beeld past.
  const waitHeight = () => world.clientHeight * 0.2;
  // Hoogste punt dat de raket kan bereiken.
  const topHeight = () => world.clientHeight - ground - rocket.offsetHeight - 26;

  // ========== De wereld tekenen ==========

  // Zet de raket op haar plaats en kleurt alles groen tot daar.
  function draw(next) {
    pose = next;
    const { cents, height, tilt, flying, chute } = next;
    const { place, part } = whereIs(cents);
    const left = xAt(cents);
    const farmDone = place > 0 || part >= 1;
    crop.style.width = `${cents <= 0 ? 0 : farmDone ? farmWidth + 28 : left + 14}px`;
    growTrees?.(cents <= 0 ? -1 : farmDone ? farmWidth : left);
    const dimFrom = part >= 1 ? padAt(place + 1) + 42 : Math.max(farmWidth, left);
    dim.style.left = `${dimFrom}px`;
    dim.style.width = `${Math.max(0, stageEnd() - dimFrom)}px`;
    bar.style.width = `${part * 100}%`;
    rocket.style.left = `${left}px`;
    rocket.style.bottom = `${ground - 4 + height}px`;
    tiltBox.style.transform = `rotate(${tilt}deg)`;
    rocket.classList.toggle('is-flying', flying && !chute);
    rocket.classList.toggle('has-chute', Boolean(chute));
    rocket.classList.toggle('is-ready', cents <= 0 && !flying);
    card.classList.toggle('is-landed', part >= 1 && !flying);
    // Tijdens het vliegen tellen we in hele euro's.
    const text = next.moving ? Math.round(cents / 100) * 100 : cents;
    amountText.textContent = t('donation_progress').replace('{total}', euro(text)).replace('{goal}', euro((place + 1) * goalCents));
    placeText.textContent = placeName(place);
    if (flying && next.moving) follow(left);
  }

  // ---------- De wereld: scrollen en tekenen wat in beeld komt ----------

  // Totale breedte van alle plaatsen.
  const stageEnd = () => farmWidth + (stageCount - 1) * PLACE_WIDTH;

  // Laat het beeld meebewegen met de raket.
  function follow(left, behavior = 'instant') {
    view.scrollTo({ left: left - view.clientWidth * 0.42, behavior });
  }

  // Tekeningen zijn groot: enkel wat in beeld is of vlakbij blijft bewaard.
  function drawNearby() {
    [...places.querySelectorAll('.donation-stage')].forEach((stage, i) => {
      const left = farmWidth + i * PLACE_WIDTH;
      const near = left < view.scrollLeft + view.clientWidth + 500 && left + PLACE_WIDTH > view.scrollLeft - 500;
      if (near && !stage.firstChild) drawPlace(i + 1, stage);
      else if (!near && stage.firstChild) stage.replaceChildren();
    });
  }

  // Voegt een element toe op een bepaalde plaats.
  function addAt(parent, className, left, content) {
    const el = document.createElement('div');
    el.className = className;
    el.style.left = `${left}px`;
    if (content) el.append(content);
    parent.append(el);
    return el;
  }

  // Maakt alle plaatsen die al bereikt zijn.
  function buildWorld(count) {
    stageCount = count;
    places.replaceChildren();
    signs.replaceChildren();
    for (let i = 1; i < count; i += 1) addAt(places, 'donation-stage', farmWidth + (i - 1) * PLACE_WIDTH);
    addAt(places, 'donation-secret', stageEnd(), '?');
    for (let i = 1; i <= count; i += 1) addAt(places, 'donation-mist', farmWidth + (i - 1) * PLACE_WIDTH);
    world.style.width = `${stageEnd() + 200}px`;

    // Geldpaaltjes langs de weg, zoals kilometerpaaltjes
    const steps = [100, 200, 500, 1000, 2500, 5000, 10000, 25000, 50000, 100000, 250000, 500000, 1000000];
    const step = steps.find((size) => goalCents / size <= 6) || goalCents;
    for (let cents = step; cents < count * goalCents; cents += step) {
      if (cents % goalCents) addSign(cents);
    }
    for (let i = 1; i <= count; i += 1) addSign(i * goalCents, 'is-goal');
    drawNearby();
  }

  // Zet een paaltje met een bedrag.
  function addSign(cents, extra = '') {
    const label = document.createElement('span');
    label.dataset.cents = cents;
    label.textContent = euro(cents);
    addAt(signs, `donation-sign ${extra}`, xAt(cents), label);
  }

  // Toont de raket stil bij dit bedrag.
  function rest(cents) {
    shownCents = cents;
    const { place, part } = whereIs(cents);
    if (stageCount !== place + 1) buildWorld(place + 1);
    const standing = onGround(part);
    draw({ cents, height: standing ? 0 : waitHeight(), tilt: standing ? 0 : REST_TILT, flying: !standing });
    follow(xAt(cents));
  }

  // Vliegt van het ene bedrag naar het andere, met een landing en een nieuwe
  // superlancering bij elk doel onderweg.
  async function fly(from, to, isDonor) {
    const withSound = isDonor;
    flight += 1;
    const current = flight;
    nextText.hidden = true;
    if (calm || from >= to) {
      rest(to);
      return;
    }
    // Wie doneert, ziet elke landing en lancering van zijn donatie. Een bezoeker die
    // lang niet geweest is, ziet enkel de laatste plaats.
    const lastStart = whereIs(to).place * goalCents;
    let at = isDonor || from >= lastStart - goalCents ? from : lastStart;
    rest(at);
    shownCents = to;
    while (at < to) {
      const place = Math.floor(at / goalCents + 1e-9);
      const target = Math.min(to, (place + 1) * goalCents);
      const isNewPlace = place > 0 && at === place * goalCents;
      if (isNewPlace && !await launchTo(place, current, withSound)) return;
      await flyPart(at, target, current, isNewPlace, withSound);
      if (current !== flight) return;
      at = target;
      if (at < to) await new Promise((resolve) => setTimeout(resolve, 900));
      if (current !== flight) return;
    }
    rest(to);
  }

  // ========== Vliegen ==========

  // De superlancering naar de volgende plaats.
  async function launchTo(place, current, withSound) {
    const start = place * goalCents;
    rocket.classList.add('is-ignited');
    const finished = await window.astrorafShow.superLaunch({
      canvas: document.getElementById('donationShow'),
      shaker: view,
      image: tiltBox.querySelector('img'),
      isCurrent: () => current === flight,
      withSound,
      rocketAt: () => ({ x: padAt(place) - view.scrollLeft, y: world.clientHeight - ground }),
      lift: (height) => draw({ cents: start, height, tilt: 0, flying: true }),
      onCovered() {
        buildWorld(place + 1);
        draw({ cents: start, height: 400, tilt: 0, flying: true });
        follow(padAt(place) + PLACE_WIDTH * 0.2);
        nextText.textContent = t('donation_next').replace('{place}', placeName(place));
        nextText.hidden = false;
      },
    });
    rocket.classList.remove('is-ignited');
    setTimeout(() => { if (current === flight) nextText.hidden = true; }, 2500);
    return finished;
  }

  // Eén vlucht binnen een plaats: in een boog omhoog en vooruit, met de neus in
  // de vliegrichting. Aan het doel gaat de parachute open en zakt de raket
  // rechtop naar beneden. Na een superlancering (`entering`) komt ze uit de lucht.
  function flyPart(from, to, current, entering, withSound) {
    const launching = from <= 0;
    const landing = to % goalCents === 0;
    const distance = (to - from) / goalCents;
    const fromHeight = launching ? 0 : entering ? world.clientHeight : waitHeight();
    const toHeight = landing ? topHeight() * 0.72 : waitHeight();
    const middle = (fromHeight + toHeight) / 2;
    const arc = entering ? 0 : Math.max(10, Math.min(topHeight() - middle, 45 + 170 * distance));
    const arcTime = 1700 + 2400 * distance;
    const chuteTime = landing ? 2600 : 0;
    const width = xAt(to) - padAt(whereIs(to).place);
    const share = from <= 0 || entering ? 1 : (xAt(to) - xAt(from)) / width;
    // Bij het vertrek van de grond eerst vooral omhoog, daarna pas vooruit.
    const forward = (time) => (launching ? time ** 1.7 : smooth(time));
    // Hoogte van de raket op dit moment van de vlucht.
    const heightAt = (time) => mix(fromHeight, toHeight, entering ? 1 - (1 - time) ** 2 : time) + arc * 4 * time * (1 - time);

    if (withSound && !entering) window.astrorafSound.launch(arcTime / 1000);
    return new Promise((resolve) => {
      let began;
      // Tekent één beeld van de vlucht.
      const step = (now) => {
        if (current !== flight) { resolve(); return; }
        began ??= now;
        const passed = now - began;
        if (passed >= arcTime + chuteTime) {
          const height = landing ? 0 : toHeight;
          draw({ cents: to, height, tilt: landing ? 0 : REST_TILT, flying: !landing });
          if (landing && withSound) window.astrorafSound.land();
          resolve();
          return;
        }
        if (passed < arcTime) {
          const time = passed / arcTime;
          const dx = (forward(Math.min(1, time + 0.01)) - forward(time)) * share * width;
          const dy = heightAt(time + 0.01) - heightAt(time);
          let tilt = Math.min(entering ? 150 : 125, Math.atan2(dx, dy) * 180 / Math.PI);
          if (!launching && !entering) tilt = mix(REST_TILT, tilt, phase(time, 0, 0.2));
          tilt = mix(tilt, landing ? 20 : REST_TILT, phase(time, entering ? 0.55 : 0.72, 1));
          // Een fractie boven het vertrekpunt: zo hoort de raket al bij de nieuwe plaats.
          const cents = Math.max(mix(from, to, forward(time)), from + 0.01);
          draw({ cents, height: heightAt(time), tilt, flying: true, moving: true });
        } else {
          if (!pose.chute && withSound) window.astrorafSound.parachute();
          const time = (passed - arcTime) / chuteTime;
          draw({
            cents: to,
            height: toHeight * (1 - time),
            tilt: 20 * Math.cos(time * Math.PI * 3.5) * (1 - time),
            flying: true,
            chute: true,
          });
        }
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  }

  // Kiest de tekenstijl: getekend of pixels.
  function setStyle(newFarm) {
    farm = newFarm;
    window.astrorafDraw.pixels = farm === window.astrorafPixelFarm;
    card.classList.toggle('is-pixels', farm === window.astrorafPixelFarm);
    tiltBox.querySelector('img').src = farm.rocket;
    tiltBox.querySelector('canvas')?.remove();
    tiltBox.append(farm.buildParachute());
    redrawScene();
  }

  // Tekent alles opnieuw, bv. als het scherm een andere breedte krijgt.
  function redrawScene() {
    farmWidth = view.clientWidth;
    farmBox.style.width = `${farmWidth}px`;
    const land = farm.drawLandscape(farmBox, document.getElementById('donationBare'), crop, document.getElementById('donationTrees'));
    ground = land.ground;
    growTrees = land.grow;
    buildWorld(stageCount);
    if (!pose) return;
    draw(pose);
    follow(xAt(pose.cents));
  }

  // ---------- Gegevens ----------

  // ========== Stand en bedankje ==========

  // Haalt het doel en het totaal op uit de database.
  async function loadProgress() {
    const { data, error } = await accountSupabase.rpc('get_donation_progress');
    if (error) throw error;
    goalCents = data.goal_cents;
    totalCents = data.total_cents;
    if (isTestSite) totalCents = Math.max(totalCents, Number(localStorage.getItem(TEST_KEY)) || 0);
  }

  // Bewaart een teststand, enkel in deze browser.
  function saveTestTotal(cents) {
    totalCents = cents;
    if (!isTestSite) return; // op de echte site is de stand na herladen weer de echte
    localStorage.setItem(TEST_KEY, cents);
    localStorage.setItem(SEEN_KEY, cents);
  }

  // Wacht tot de raket in beeld staat.
  function whenVisible() {
    return new Promise((resolve) => {
      const observer = new IntersectionObserver((entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        resolve();
      }, { threshold: 0.6 });
      observer.observe(scene);
    });
  }

  // Terug van Mollie: onthouden welke betaling van deze koper is.
  function rememberReturn(id) {
    const saved = JSON.parse(sessionStorage.getItem('astroraf-donation-show') || 'null');
    sessionStorage.removeItem('astroraf-donation-show');
    localStorage.setItem(PENDING_KEY, JSON.stringify({ id, name: saved?.name || '', order: returnParams.has('order') }));
    // Bij een bestelling leest en wist cart.js het adres zelf.
    if (!returnParams.has('order')) history.replaceState(null, '', window.location.pathname);
  }

  // Vraagt of een donatie betaald is.
  async function fetchDonation(id) {
    const res = await fetch(`/api/checkout/donation?id=${encodeURIComponent(id)}`);
    if (!res.ok) throw new Error(`status ${res.status}`);
    return res.json();
  }

  // Wachten tot de betaling bevestigd is, en dan de show en de vlucht.
  async function handleReturn(pending) {
    rest(totalCents);
    card.scrollIntoView({ block: 'center' });
    setStatus('donation_confirming');
    const deadline = Date.now() + 20000;
    while (Date.now() < deadline) {
      const donation = await fetchDonation(pending.id);
      if (donation.status === 'paid') {
        await celebrate(pending, donation);
        return;
      }
      if (['failed', 'canceled', 'expired'].includes(donation.status)) {
        localStorage.removeItem(PENDING_KEY);
        setStatus('donation_failed');
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }
    setStatus('donation_pending');
    if (isTestSite) status.append(' Testversie: Mollie kan de betaling pas bevestigen als "Vercel Authentication" uit staat (Vercel, Settings, Deployment Protection).');
  }

  // Viert een betaalde donatie: de raket vliegt en het bedankje verschijnt.
  async function celebrate(pending, donation) {
    await loadProgress();
    // Een testbetaling telt niet mee in de echte stand, maar vliegt wel.
    const from = donation.is_test ? totalCents : totalCents - donation.amount_cents;
    if (donation.is_test && isTestSite) saveTestTotal(from + donation.amount_cents);
    const show = { id: pending.id, name: pending.name, cents: donation.amount_cents, from };
    localStorage.setItem(SHOW_KEY, JSON.stringify(show));
    localStorage.removeItem(PENDING_KEY);
    againBtn.hidden = false;
    if (pending.order) document.getElementById('shopOrderStatusModal').hidden = true;
    window.astrorafCart.removeDonation();
    rest(from);
    setStatus('donation_thanks');
    await playShow(show, pending.order);
    localStorage.setItem(SEEN_KEY, totalCents);
  }

  // De show, en daarna het stukje dat de raket dankzij deze koper vloog.
  async function playShow(show, isOrder) {
    await showThanks(show, isOrder);
    await fly(show.from, show.from + show.cents, true);
  }

  againBtn.addEventListener('click', async () => {
    againBtn.disabled = true;
    const show = read(SHOW_KEY);
    await playShow(show, false);
    againBtn.disabled = false;
    // Terug naar waar de raket nu echt is, tenzij er intussen iets anders vliegt.
    const current = flight;
    await new Promise((resolve) => setTimeout(resolve, 2000));
    if (current === flight) rest(totalCents);
  });

  // Vuurwerk over het hele scherm, met de voornaam als die ingevuld werd.
  function showThanks({ id, name, cents }, isOrder) {
    document.getElementById('donationThanksTitle').textContent = name ? t('donation_special_name').replace('{name}', name) : t('donation_special_title');
    document.getElementById('donationThanksText').textContent = t('donation_special_text').replace('{amount}', euro(cents));
    document.getElementById('donationThanksOrder').textContent = isOrder ? t('checkout_order_success') : '';
    thanks.hidden = false;
    const stop = window.astrorafShow.thankYou({
      canvas: document.getElementById('donationThanksCanvas'),
      image: tiltBox.querySelector('img'),
      word: (name || t('donation_special_word')).toUpperCase(),
      seed: parseInt(id.slice(0, 7), 16) || 1,
      calm,
      withSound: true,
    });
    const closeBtn = document.getElementById('donationThanksClose');
    closeBtn.focus({ preventScroll: true });
    return new Promise((resolve) => {
      // Sluit het bedankje.
      const close = () => {
        stop();
        thanks.hidden = true;
        document.removeEventListener('keydown', onKey);
        card.scrollIntoView({ block: 'center' });
        resolve();
      };
      // Escape sluit het bedankje ook.
      const onKey = (event) => { if (event.key === 'Escape') close(); };
      closeBtn.addEventListener('click', close, { once: true });
      document.addEventListener('keydown', onKey);
    });
  }

  // ---------- Doneren ----------

  // ========== Knoppen ==========

  // Het gekozen of ingevulde bedrag.
  const chosenCents = () => Math.round(Number(customInput.value || form.querySelector('[aria-pressed="true"]').dataset.amount) * 100);

  // Duidt de gekozen bedragknop aan.
  function selectAmount(button) {
    form.querySelectorAll('[data-amount]').forEach((other) => {
      other.setAttribute('aria-pressed', String(other === button));
    });
  }

  form.querySelectorAll('[data-amount]').forEach((button) => {
    button.addEventListener('click', () => {
      customInput.value = '';
      selectAmount(button);
    });
  });
  customInput.addEventListener('input', () => {
    selectAmount(customInput.value ? null : form.querySelector('[data-amount="10"]'));
  });

  document.getElementById('donationToCart').addEventListener('click', () => {
    if (!form.reportValidity()) return;
    setStatus(window.astrorafCart.addDonation(chosenCents()) ? 'donation_in_cart' : 'donation_cart_max');
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    setStatus(null);
    window.astrorafCart.donateNow(chosenCents());
  });

  // ---------- Beheer en test ----------

  // De testknoppen en het doel zijn enkel voor wie de shop mag bewerken.
  async function showShopTools() {
    const { data: { session } } = await accountSupabase.auth.getSession();
    if (!session || session.user.is_anonymous || !session.user.email) return;
    const { data: canEdit } = await accountSupabase.rpc('can_edit_shop');
    if (canEdit !== true) return;
    buildTestButtons();
    // Na de eerste donatie ligt het doel vast (zie 0030_donations.sql).
    editBtn.hidden = totalCents > 0 || !window.astrorafCanEditHere(true);
  }

  editBtn.addEventListener('click', async () => {
    const answer = window.prompt('Bij welk bedrag landt de raket? (in euro)', goalCents / 100);
    if (answer === null) return;
    const cents = Math.round(Number(answer.replace(',', '.')) * 100);
    if (!(cents >= 1000 && cents <= 10000000)) {
      window.alert('Vul een bedrag in tussen 10 en 100000 euro.');
      return;
    }
    const { data, error } = await accountSupabase.from('donation_goal').update({ goal_cents: cents }).eq('id', true).select('goal_cents');
    if (error || !data.length) {
      window.alert(`Opslaan mislukt: ${error?.message || 'geen toegang'}`);
      return;
    }
    flight += 1;
    goalCents = cents;
    buildWorld(whereIs(totalCents).place + 1);
    rest(totalCents);
  });

  // Enkel op de testversie: de vlucht bekijken zonder te betalen.
  function buildTestButtons() {
    const row = document.createElement('p');
    row.className = 'donation-test';
    // Voegt een testknop toe.
    const add = (label, onClick) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'material-btn';
      button.textContent = label;
      button.addEventListener('click', onClick);
      row.append(button);
    };
    // Laat de raket vliegen zonder te betalen.
    const testFly = (cents) => {
      const from = shownCents;
      saveTestTotal(cents);
      fly(from, cents, true);
    };
    add('Test: + € 10', () => testFly(shownCents + 1000));
    add('Test: tot het volgende doel', () => testFly((Math.floor(shownCents / goalCents) + 1) * goalCents));
    add('Test: alle plaatsen tonen', () => { flight += 1; saveTestTotal((PLACE_COUNT + 2) * goalCents); rest(totalCents); });
    add('Test: opnieuw', () => { flight += 1; saveTestTotal(0); rest(0); });
    add('Test: show na betaling', async () => {
      const show = { id: Math.random().toString(16).slice(2).padEnd(7, '1'), name: window.prompt('Voornaam van de klant? (leeg = zonder naam)', 'Raf') || '', cents: 1000, from: shownCents };
      if (isTestSite) {
        localStorage.setItem(SHOW_KEY, JSON.stringify(show));
        againBtn.hidden = false;
      }
      saveTestTotal(show.from + show.cents);
      await playShow(show, false);
    });
    add('Test: getekend of pixels', () => setStyle(farm === window.astrorafFarm ? window.astrorafPixelFarm : window.astrorafFarm));
    add('Test: + € 300', () => testFly(shownCents + 30000));
    card.append(row);
  }

  document.addEventListener('astroraf-lang-changed', () => {
    signs.querySelectorAll('span').forEach((label) => { label.textContent = euro(Number(label.dataset.cents)); });
    if (pose) draw(pose);
    setStatus(statusKey);
  });

  // ---------- Geluid en nog eens kijken ----------

  // Zet het juiste luidsprekertje op de geluidsknop.
  function showSound() {
    soundBtn.textContent = window.astrorafSound.muted ? '🔇' : '🔊';
    soundBtn.setAttribute('aria-pressed', String(!window.astrorafSound.muted));
  }
  soundBtn.addEventListener('click', () => {
    window.astrorafSound.toggle();
    showSound();
  });
  rocket.addEventListener('click', () => {
    if (shownCents > 0) fly(whereIs(shownCents).place * goalCents, shownCents, true);
  });

  // ---------- Rondkijken ----------

  view.addEventListener('scroll', drawNearby, { passive: true });
  // Koppelt een knop die naar een plaats in het landschap scrolt.
  const look = (id, left) => document.getElementById(id).addEventListener('click', () => view.scrollTo({ left: left(), behavior: calm ? 'instant' : 'smooth' }));
  look('donationToStart', () => 0);
  look('donationBack', () => view.scrollLeft - view.clientWidth * 0.8);
  look('donationAhead', () => view.scrollLeft + view.clientWidth * 0.8);
  look('donationToRocket', () => xAt(shownCents) - view.clientWidth * 0.42);
  // Slepen met de muis; op een aanraakscherm scrolt de browser zelf.
  let dragFrom = null;
  view.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' && event.button === 0) dragFrom = { x: event.clientX, left: view.scrollLeft };
  });
  window.addEventListener('pointermove', (event) => {
    if (!dragFrom) return;
    if (Math.abs(event.clientX - dragFrom.x) > 4) view.classList.add('is-dragging');
    view.scrollLeft = dragFrom.left - (event.clientX - dragFrom.x);
  });
  window.addEventListener('pointerup', () => {
    dragFrom = null;
    setTimeout(() => view.classList.remove('is-dragging'));
  });
  // Loslaten na het slepen telt niet als een klik op een dier of op de raket.
  view.addEventListener('click', (event) => {
    if (view.classList.contains('is-dragging')) event.stopPropagation();
  }, true);
  view.addEventListener('dragstart', (event) => event.preventDefault());

  // ---------- Start ----------

  if (returnId) rememberReturn(returnId);
  try {
    await loadProgress();
  } catch (err) {
    console.error('AstroRaf: donaties laden mislukt', err);
    if (!isTestSite) return; // zonder juiste stand liever niets tonen
    totalCents = Number(localStorage.getItem(TEST_KEY)) || 0;
  }
  card.hidden = false;
  showSound();
  setStyle(farm);
  let drawnWidth = scene.clientWidth;
  new ResizeObserver(() => {
    if (!scene.clientWidth || scene.clientWidth === drawnWidth) return;
    drawnWidth = scene.clientWidth;
    redrawScene();
  }).observe(scene);
  showShopTools().catch((err) => console.error('AstroRaf: recht op de shop nakijken mislukt', err));

  againBtn.hidden = !read(SHOW_KEY);
  const pending = read(PENDING_KEY);
  if (returnId) {
    handleReturn(pending).catch((err) => {
      console.error('AstroRaf: donatie bevestigen mislukt', err);
      setStatus('donation_pending');
    });
    return;
  }
  // Werd een betaling pas later bevestigd, dan krijgt de koper de show nu.
  if (pending) {
    try {
      const donation = await fetchDonation(pending.id);
      if (donation.status === 'paid') {
        await celebrate({ ...pending, order: false }, donation);
        return;
      }
      if (['failed', 'canceled', 'expired'].includes(donation.status)) localStorage.removeItem(PENDING_KEY);
    } catch (err) {
      console.error('AstroRaf: eerdere donatie nakijken mislukt', err);
    }
  }

  // De raket vertrekt van waar deze bezoeker haar de vorige keer zag.
  const seen = Math.min(Number(localStorage.getItem(SEEN_KEY)) || 0, totalCents);
  rest(seen);
  await whenVisible();
  if (flight === 0) await fly(seen, totalCents);
  localStorage.setItem(SEEN_KEY, totalCents);
});

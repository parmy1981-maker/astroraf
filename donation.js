// Donaties in de shop: een levensbalk in de vorm van een akker. Hoe meer er
// gedoneerd is, hoe verder de akker groen kleurt en hoe verder de raket vliegt.
// Bij het doel landt ze.
document.addEventListener('DOMContentLoaded', async () => {
  const card = document.getElementById('donation');
  const scene = document.getElementById('donationScene');
  const rocket = document.getElementById('donationRocket');
  const crop = document.getElementById('donationCrop');
  const amountText = document.getElementById('donationAmount');
  const status = document.getElementById('donationStatus');
  const form = document.getElementById('donationForm');
  const customInput = document.getElementById('donationCustom');
  const editBtn = document.getElementById('donationGoalEdit');

  const HOVER = 46; // hoogte boven de akker tijdens het vliegen (px)
  const HOP = 34; // extra hoogte halverwege een vlucht (px)
  const TILT = 58; // schuine stand tijdens het vliegen (graden)
  const SEEN_KEY = 'astroraf-donation-seen';
  const isTestSite = window.location.hostname.endsWith('.vercel.app');
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let goalCents = 15000;
  let totalCents = 0; // de echte stand
  let shownCents = 0; // wat de balk nu toont
  let flight = 0; // nummer van de lopende vlucht; een nieuwe vlucht stopt de vorige
  let statusKey = null;

  function currentLang() {
    return localStorage.getItem('astroraf-lang') || 'nl';
  }

  function t(key) {
    return (translations[currentLang()] || translations.nl)[key];
  }

  function euro(cents) {
    const locale = { nl: 'nl-BE', en: 'en-IE', fr: 'fr-BE', de: 'de-DE' }[currentLang()];
    return new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR', minimumFractionDigits: cents % 100 ? 2 : 0 })
      .format(cents / 100);
  }

  function setStatus(key) {
    statusKey = key;
    status.textContent = key ? t(key) : '';
  }

  const share = (cents) => Math.min(1, Math.max(0, cents / goalCents));
  const mix = (a, b, part) => a + (b - a) * part;
  const smooth = (part) => part * part * (3 - 2 * part);
  // Deel van de vlucht tussen twee momenten, van 0 tot 1.
  const phase = (time, start, end) => smooth(Math.min(1, Math.max(0, (time - start) / (end - start))));
  const onGround = (part) => part <= 0 || part >= 1;

  function draw(cents, height, tilt, flying) {
    const part = share(cents);
    shownCents = cents;
    crop.style.width = `${part * 100}%`;
    rocket.style.left = `${part * 100}%`;
    // Zo blijft de raket aan het begin en het einde binnen het beeld.
    rocket.style.setProperty('--shift', `${-part * 100}%`);
    rocket.style.setProperty('--height', `${-height}px`);
    rocket.style.setProperty('--tilt', `${tilt}deg`);
    rocket.classList.toggle('is-flying', flying);
    rocket.classList.toggle('is-ready', part <= 0 && !flying);
    card.classList.toggle('is-landed', part >= 1 && !flying);
    amountText.textContent = t('donation_progress')
      .replace('{total}', euro(flying && !onGround(part) && Math.round(cents) !== totalCents ? Math.round(cents / 100) * 100 : Math.round(cents))).replace('{goal}', euro(goalCents));
  }

  function rest(cents) {
    const ground = onGround(share(cents));
    draw(cents, ground ? 0 : HOVER, ground ? 0 : TILT, !ground);
  }

  function fly(from, to) {
    flight += 1;
    const current = flight;
    const startOnGround = onGround(share(from));
    const endOnGround = onGround(share(to));
    if (calm || share(from) === share(to)) {
      rest(to);
      return Promise.resolve();
    }
    const duration = 3200 + 2600 * Math.abs(share(to) - share(from));
    return new Promise((resolve) => {
      let began;
      const step = (now) => {
        if (current !== flight) { resolve(); return; }
        began ??= now;
        const time = Math.min(1, (now - began) / duration);
        if (time === 1) { rest(to); resolve(); return; }
        // Eerst opstijgen, dan vooruit, en aan het doel rechtop komen en landen.
        const up = startOnGround ? phase(time, 0, 0.35) : 1;
        const down = endOnGround ? phase(time, 0.72, 1) : 0;
        const forward = phase(time, startOnGround ? 0.15 : 0, endOnGround ? 0.82 : 1);
        const height = HOVER * up * (1 - down) + HOP * Math.sin(Math.PI * time);
        const upright = Math.max(startOnGround ? 1 - phase(time, 0.12, 0.4) : 0, endOnGround ? phase(time, 0.62, 0.85) : 0);
        draw(mix(from, to, forward), height, TILT * (1 - upright), true);
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  }

  // ---------- Gegevens ----------

  async function loadProgress() {
    const { data, error } = await accountSupabase.rpc('get_donation_progress');
    if (error) throw error;
    goalCents = data.goal_cents;
    totalCents = data.total_cents;
  }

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

  // Terug van Mollie: wachten tot de betaling bevestigd is en dan vliegen.
  async function handleReturn(id) {
    history.replaceState(null, '', window.location.pathname);
    rest(totalCents);
    card.scrollIntoView({ block: 'center' });
    setStatus('donation_confirming');
    const deadline = Date.now() + 20000;
    while (Date.now() < deadline) {
      const res = await fetch(`/api/checkout/donation?id=${encodeURIComponent(id)}`);
      if (!res.ok) throw new Error(`status ${res.status}`);
      const donation = await res.json();
      if (donation.status === 'paid') {
        await loadProgress();
        // Een testbetaling telt niet mee in de echte stand, maar vliegt wel.
        const before = donation.is_test ? totalCents : totalCents - donation.amount_cents;
        rest(before);
        setStatus('donation_thanks');
        await fly(before, before + donation.amount_cents);
        localStorage.setItem(SEEN_KEY, totalCents);
        return;
      }
      if (['failed', 'canceled', 'expired'].includes(donation.status)) {
        setStatus('donation_failed');
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }
    setStatus('donation_pending');
  }

  // ---------- Doneren ----------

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

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const amount = customInput.value || form.querySelector('[aria-pressed="true"]').dataset.amount;
    const submitBtn = form.querySelector('[type="submit"]');
    submitBtn.disabled = true;
    setStatus('donation_starting');
    try {
      const res = await fetch('/api/checkout/donation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amountCents: Math.round(Number(amount) * 100), lang: currentLang() }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error);
      window.location.href = body.checkoutUrl;
    } catch (err) {
      console.error('AstroRaf: donatie starten mislukt', err);
      setStatus('donation_failed');
      submitBtn.disabled = false;
    }
  });
  // Wie bij Mollie op "terug" drukt, kan de knop opnieuw gebruiken.
  window.addEventListener('pageshow', (event) => {
    if (!event.persisted) return;
    form.querySelector('[type="submit"]').disabled = false;
    setStatus(null);
  });

  // ---------- Beheer en test ----------

  async function showGoalButton() {
    const { data: { session } } = await accountSupabase.auth.getSession();
    if (!session || session.user.is_anonymous || !session.user.email) return;
    const { data } = await accountSupabase.rpc('can_edit_shop');
    editBtn.hidden = !window.astrorafCanEditHere(Boolean(data));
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
    rest(totalCents);
  });

  // Enkel op de testversie: de vlucht bekijken zonder te betalen.
  function buildTestButtons() {
    const row = document.createElement('p');
    row.className = 'donation-test';
    const add = (label, onClick) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'material-btn';
      button.textContent = label;
      button.addEventListener('click', onClick);
      row.append(button);
    };
    add('Test: + € 10', () => fly(shownCents, shownCents + 1000));
    add('Test: tot het doel', () => fly(shownCents, goalCents));
    add('Test: opnieuw', () => { flight += 1; rest(0); });
    card.append(row);
  }

  document.addEventListener('astroraf-lang-changed', () => {
    draw(shownCents, parseFloat(rocket.style.getPropertyValue('--height')) * -1, parseFloat(rocket.style.getPropertyValue('--tilt')), rocket.classList.contains('is-flying'));
    setStatus(statusKey);
  });

  // ---------- Start ----------

  if (isTestSite) buildTestButtons();
  try {
    await loadProgress();
  } catch (err) {
    console.error('AstroRaf: donaties laden mislukt', err);
    if (!isTestSite) return; // zonder juiste stand liever niets tonen
  }
  card.hidden = false;
  showGoalButton().catch((err) => console.error('AstroRaf: recht op de shop nakijken mislukt', err));

  const returnId = new URLSearchParams(window.location.search).get('donation');
  if (returnId) {
    handleReturn(returnId).catch((err) => {
      console.error('AstroRaf: donatie bevestigen mislukt', err);
      setStatus('donation_pending');
    });
    return;
  }

  // De raket vertrekt van waar deze bezoeker haar de vorige keer zag.
  const seen = Math.min(Number(localStorage.getItem(SEEN_KEY)) || 0, totalCents);
  rest(seen);
  await whenVisible();
  if (shownCents === seen) await fly(seen, totalCents);
  localStorage.setItem(SEEN_KEY, totalCents);
});

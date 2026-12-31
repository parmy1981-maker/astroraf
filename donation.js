// Donaties in de shop: een levensbalk in de vorm van een akker. Hoe meer er
// gedoneerd is, hoe verder de akker groen kleurt en hoe verder de raket vliegt.
// Bij het doel landt ze.
document.addEventListener('DOMContentLoaded', async () => {
  const card = document.getElementById('donation');
  const scene = document.getElementById('donationScene');
  const rocket = document.getElementById('donationRocket');
  const crop = document.getElementById('donationCrop');
  const bar = document.getElementById('donationBar');
  const tiltBox = document.getElementById('donationTilt');
  const soundBtn = document.getElementById('donationSound');
  const amountText = document.getElementById('donationAmount');
  const status = document.getElementById('donationStatus');
  const form = document.getElementById('donationForm');
  const customInput = document.getElementById('donationCustom');
  const editBtn = document.getElementById('donationGoalEdit');

  const SEEN_KEY = 'astroraf-donation-seen';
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
  const REST_TILT = 62; // schuine stand als de raket in de lucht wacht (graden)

  // Hoogte waarop de raket wacht, en het hoogste punt dat nog in beeld past.
  const waitHeight = () => scene.clientHeight * 0.2;
  const topHeight = () => scene.clientHeight - ground - rocket.offsetHeight - 26;

  function draw(next) {
    pose = next;
    const { cents, height, tilt, flying, chute } = next;
    const part = share(cents);
    // Midden van de eerste en de laatste heuvel, waar de raket vertrekt en landt
    const left = 42 + part * (scene.clientWidth - 84);
    crop.style.width = `${part <= 0 ? 0 : part >= 1 ? scene.clientWidth + 28 : left + 14}px`;
    growTrees?.(part <= 0 ? -1 : part >= 1 ? scene.clientWidth : left);
    bar.style.width = `${part * 100}%`;
    rocket.style.left = `${left}px`;
    rocket.style.bottom = `${ground - 4 + height}px`;
    tiltBox.style.transform = `rotate(${tilt}deg)`;
    rocket.classList.toggle('is-flying', flying && !chute);
    rocket.classList.toggle('has-chute', Boolean(chute));
    rocket.classList.toggle('is-ready', part <= 0 && !flying);
    card.classList.toggle('is-landed', part >= 1 && !flying);
    // Tijdens het vliegen tellen we in hele euro's.
    const text = next.moving ? Math.round(cents / 100) * 100 : cents;
    amountText.textContent = t('donation_progress').replace('{total}', euro(text)).replace('{goal}', euro(goalCents));
  }

  function rest(cents) {
    shownCents = cents;
    const standing = onGround(share(cents));
    draw({ cents, height: standing ? 0 : waitHeight(), tilt: standing ? 0 : REST_TILT, flying: !standing });
  }

  // Eén vlucht: in een boog omhoog en vooruit, met de neus in de vliegrichting.
  // Aan het doel gaat de parachute open en zakt de raket rechtop naar beneden.
  function fly(from, to, withSound) {
    flight += 1;
    const current = flight;
    const start = share(from);
    const end = share(to);
    if (calm || start === end) {
      rest(to);
      return Promise.resolve();
    }
    shownCents = to;
    const launching = onGround(start);
    const landing = onGround(end);
    const distance = end - start;
    const fromHeight = launching ? 0 : waitHeight();
    const toHeight = landing ? topHeight() * 0.72 : waitHeight();
    const middle = (fromHeight + toHeight) / 2;
    const arc = Math.max(10, Math.min(topHeight() - middle, 45 + 170 * distance));
    const arcTime = 1700 + 2400 * distance;
    const chuteTime = landing ? 2600 : 0;
    const width = scene.clientWidth - 84;
    // Bij het vertrek van de grond eerst vooral omhoog, daarna pas vooruit.
    const forward = (time) => (launching ? time ** 1.7 : smooth(time));
    const heightAt = (time) => mix(fromHeight, toHeight, time) + arc * 4 * time * (1 - time);

    if (withSound) window.astrorafSound.launch(arcTime / 1000);
    return new Promise((resolve) => {
      let began;
      const step = (now) => {
        if (current !== flight) { resolve(); return; }
        began ??= now;
        const passed = now - began;
        if (passed >= arcTime + chuteTime) {
          rest(to);
          if (landing && withSound) window.astrorafSound.land();
          resolve();
          return;
        }
        if (passed < arcTime) {
          const time = passed / arcTime;
          const dx = (forward(Math.min(1, time + 0.01)) - forward(time)) * distance * width;
          const dy = heightAt(time + 0.01) - heightAt(time);
          let tilt = Math.min(125, Math.atan2(dx, dy) * 180 / Math.PI);
          if (!launching) tilt = mix(REST_TILT, tilt, phase(time, 0, 0.2));
          tilt = mix(tilt, landing ? 20 : REST_TILT, phase(time, 0.72, 1));
          draw({ cents: mix(from, to, forward(time)), height: heightAt(time), tilt, flying: true, moving: true });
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

  function setStyle(newFarm) {
    farm = newFarm;
    card.classList.toggle('is-pixels', farm === window.astrorafPixelFarm);
    tiltBox.querySelector('img').src = farm.rocket;
    tiltBox.querySelector('canvas')?.remove();
    tiltBox.append(farm.buildParachute());
    redrawScene();
  }

  function redrawScene() {
    const land = farm.drawLandscape(scene, document.getElementById('donationBare'), crop, document.getElementById('donationTrees'));
    ground = land.ground;
    growTrees = land.grow;
    if (pose) draw(pose);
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
        await fly(before, before + donation.amount_cents, true);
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
    add('Test: + € 10', () => fly(shownCents, shownCents + 1000, true));
    add('Test: tot het doel', () => fly(shownCents, goalCents, true));
    add('Test: opnieuw', () => { flight += 1; rest(0); });
    add('Test: getekend of pixels', () => setStyle(farm === window.astrorafFarm ? window.astrorafPixelFarm : window.astrorafFarm));
    card.append(row);
  }

  document.addEventListener('astroraf-lang-changed', () => {
    if (pose) draw(pose);
    setStatus(statusKey);
  });

  // ---------- Geluid en nog eens kijken ----------

  function showSound() {
    soundBtn.textContent = window.astrorafSound.muted ? '🔇' : '🔊';
    soundBtn.setAttribute('aria-pressed', String(!window.astrorafSound.muted));
  }
  soundBtn.addEventListener('click', () => {
    window.astrorafSound.toggle();
    showSound();
  });
  rocket.addEventListener('click', () => {
    if (shownCents > 0) fly(0, shownCents, true);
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
  showSound();
  setStyle(farm);
  let drawnWidth = scene.clientWidth;
  new ResizeObserver(() => {
    if (!scene.clientWidth || scene.clientWidth === drawnWidth) return;
    drawnWidth = scene.clientWidth;
    redrawScene();
  }).observe(scene);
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

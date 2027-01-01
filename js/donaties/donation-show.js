// Vuurwerk bij de donaties (zie donation.js): de superlancering naar de volgende
// plaats en het persoonlijke bedankje na een aankoop.
(() => {
  const { random, blob, shade } = window.astrorafDraw;
  const { paintProp, propNames } = window.astrorafWorld;
  const TURN = Math.PI * 2;
  const BRIGHT = ['#ff5d7a', '#ffd23f', '#6fe07a', '#6cc6f0', '#b28cff', '#ff9a3a', '#ffffff'];
  // Laat een beweging zacht starten en stoppen.
  const smooth = (part) => { const t = Math.min(1, Math.max(0, part)); return t * t * (3 - 2 * t); };

  // Zet het tekenvlak op de juiste grootte en scherpte.
  function fit(canvas) {
    const scale = Math.min(2, window.devicePixelRatio || 1);
    const { width, height } = canvas.getBoundingClientRect();
    canvas.width = width * scale;
    canvas.height = height * scale;
    const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    return { ctx, width, height };
  }

  // Alles wat rondvliegt: vonken, rook en letters van sterretjes.
  function makeParticles() {
    let list = [];
    return {
      add(particle) { if (list.length < 2600) list.push({ age: 0, life: 1, vx: 0, vy: 0, gravity: 0, drag: 0, size: 2, color: '#ffffff', ...particle }); },
      burst(x, y, count, speed, colors, options = {}) {
        for (let i = 0; i < count; i += 1) {
          const angle = Math.random() * TURN;
          const power = speed * (0.35 + Math.random() * 0.65);
          this.add({ x, y, vx: Math.cos(angle) * power, vy: Math.sin(angle) * power, gravity: 60, drag: 1.1, life: 1 + Math.random(), size: 1.4 + Math.random() * 1.8, color: colors[i % colors.length], ...options });
        }
      },
      heart(x, y, size, color) {
        for (let i = 0; i < 90; i += 1) {
          const a = (i / 90) * TURN;
          this.add({ x, y, vx: 16 * Math.sin(a) ** 3 * size, vy: -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) * size, drag: 1.5, gravity: 14, life: 2.2, size: 2.4, color });
        }
      },
      smoke(x, y, push = 60, color = '235, 238, 245') {
        this.add({ x, y, vx: (Math.random() - 0.5) * push * 2, vy: -Math.random() * 18, drag: 1.4, life: 0.9 + Math.random() * 1.1, size: 7 + Math.random() * 12, smoke: color });
      },
      step(ctx, dt) {
        list = list.filter((p) => p.age < p.life);
        list.forEach((p) => {
          p.age += dt;
          if (p.toX !== undefined) { // sterretje dat naar zijn plaats in een letter vliegt
            const pull = Math.min(1, dt * 3.4);
            p.x += (p.toX - p.x) * pull;
            p.y += (p.toY - p.y) * pull;
            blob(ctx, p.color, p.x, p.y, p.size * (0.75 + 0.35 * Math.sin(p.age * 5 + p.toX)));
            return;
          }
          p.vx *= 1 - Math.min(1, p.drag * dt);
          p.vy = p.vy * (1 - Math.min(1, p.drag * dt)) + p.gravity * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          const left = 1 - p.age / p.life;
          if (p.smoke) blob(ctx, `rgba(${p.smoke}, ${left * 0.4})`, p.x, p.y, p.size * (1 + p.age * 1.7));
          else {
            ctx.globalAlpha = Math.max(0, Math.min(1, left * 1.6));
            blob(ctx, p.color, p.x, p.y, p.size * (0.5 + left * 0.5));
            ctx.globalAlpha = 1;
          }
        });
      },
    };
  }

  // Tekent de raket met haar vlam.
  function drawRocket(ctx, image, x, y, angle, height, flame = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    const length = height * (0.7 + Math.random() * 0.25) * flame;
    [['#ff6a2b', 0.13, 1], ['#ffd23f', 0.09, 0.72], ['#ffffff', 0.045, 0.42]].forEach(([color, wide, part]) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(-height * wide, height * 0.47);
      ctx.quadraticCurveTo(0, height * 0.5 + length * part * 1.5, height * wide, height * 0.47);
      ctx.fill();
    });
    const width = height * (image.naturalWidth / image.naturalHeight || 0.34);
    ctx.drawImage(image, -width / 2, -height / 2, width, height);
    ctx.restore();
  }

  // Tekent de planeten die voorbijkomen.
  function drawPlanets(ctx, width, height, shift) {
    [[0.2, 0.3, 26, '#e88f5a', '#8f3c2c'], [0.72, 0.24, 34, '#8fd0f5', '#2f6fb8'], [0.5, 0.78, 17, '#d7b6ff', '#6a3fa8'], [0.92, 0.7, 22, '#ffe08a', '#c98a2b']].forEach(([px, py, r, light, dark], i) => {
      const x = (((px * width - shift * (40 + i * 26)) % (width + 160)) + width + 160) % (width + 160) - 80;
      blob(ctx, shade(ctx, x - r, 0, x + r, 0, light, dark), x, py * height, r);
      if (i !== 1) return;
      ctx.strokeStyle = 'rgba(255, 240, 200, 0.8)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(x, py * height, r * 1.7, r * 0.42, -0.3, -0.3, Math.PI + 0.3);
      ctx.stroke();
    });
  }

  // De superlancering: aftellen, opstijgen, een looping door de ruimte. Zolang
  // het ruimtebeeld alles bedekt, wisselt `onCovered` de plaats eronder.
  // `lift(px)` tilt de echte raket op; `isCurrent` zegt of de vlucht nog loopt.
  function superLaunch({ canvas, shaker, image, rocketAt, lift, isCurrent, onCovered, withSound }) {
    const COUNT = 2.4;
    const COVER = 3.3;
    const LEAVE = 7;
    const END = 7.7;
    canvas.hidden = false;
    const { ctx, width, height } = fit(canvas);
    let sparks = makeParticles();
    const trail = [];
    const rand = random(12);
    const stars = Array.from({ length: 150 }, () => [rand() * width, rand() * height, 0.4 + rand() * 1.6]);
    const visitor = paintProp('spacecow');
    let covered = false;
    if (withSound) window.astrorafSound.superLaunch(COUNT, END - COUNT);

    return new Promise((resolve) => {
      let began;
      let last;
      // Stopt de show en ruimt op.
      const stop = (finished) => {
        canvas.hidden = true;
        shaker.style.transform = '';
        resolve(finished);
      };
      // Tekent één beeld van de superlancering.
      const step = (now) => {
        if (!isCurrent()) { stop(false); return; }
        began ??= now;
        const time = (now - began) / 1000;
        const dt = Math.min(0.05, (now - (last ?? now)) / 1000);
        last = now;
        if (time >= END) { stop(true); return; }
        ctx.clearRect(0, 0, width, height);

        if (!covered) {
          const base = rocketAt();
          const rising = Math.max(0, time - COUNT);
          const power = time < COUNT ? time / COUNT : 1.6;
          for (let i = 0; i < power * 2; i += 1) sparks.smoke(base.x + (Math.random() - 0.5) * 24, base.y + 8 - rising * rising * 40, 110 * power);
          if (rising) {
            lift(rising * rising * 420);
            sparks.burst(base.x, base.y - rising * rising * 420 + 6, 7, 150, ['#ffd23f', '#ff8a3a', '#ffffff'], { life: 0.7, vy: 120 + Math.random() * 120 });
          }
          shaker.style.transform = `translate(${(Math.random() - 0.5) * power * 5}px, ${(Math.random() - 0.5) * power * 5}px)`;
          sparks.step(ctx, dt);
          if (time < COUNT) {
            const part = (time / COUNT) * 3;
            const pop = part % 1;
            ctx.save();
            ctx.translate(width / 2, height * 0.42);
            ctx.scale(1.7 - smooth(pop * 3) * 0.7, 1.7 - smooth(pop * 3) * 0.7);
            ctx.globalAlpha = 1 - Math.max(0, pop - 0.7) / 0.3;
            ctx.font = '900 110px Inter, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.lineWidth = 14;
            ctx.strokeStyle = '#16224f';
            ctx.fillStyle = BRIGHT[Math.floor(part)];
            ctx.strokeText(3 - Math.floor(part), 0, 0);
            ctx.fillText(3 - Math.floor(part), 0, 0);
            ctx.restore();
          }
        }

        if (time > COVER - 0.6) { // de ruimte schuift van boven over het beeld en later weer weg
          const slide = -height * (1 - smooth((time - COVER + 0.6) / 0.6)) - height * smooth((time - LEAVE) / (END - LEAVE));
          ctx.save();
          ctx.translate(0, slide);
          ctx.fillStyle = shade(ctx, 0, 0, 0, height, '#05061a', '#1b1147', '#43206b');
          ctx.fillRect(0, 0, width, height + 1);
          const trip = time - COVER;
          stars.forEach(([sx, sy, speed]) => {
            const x = (((sx - trip * speed * 420) % width) + width) % width;
            ctx.strokeStyle = `rgba(255, 255, 255, ${0.25 + speed * 0.4})`;
            ctx.lineWidth = speed;
            ctx.beginPath();
            ctx.moveTo(x, sy);
            ctx.lineTo(x + 8 + speed * 26, sy);
            ctx.stroke();
          });
          drawPlanets(ctx, width, height, Math.max(0, trip) * 3);
          const drift = width * 1.15 - trip * width * 0.42;
          ctx.save();
          ctx.translate(drift, height * 0.3 + Math.sin(trip * 2) * 14);
          ctx.rotate(trip * 1.3);
          ctx.drawImage(visitor, -52, -43, 104, 86);
          ctx.restore();

          // Aanvliegen, een looping, en er met volle kracht vandoor
          const ride = Math.max(0, trip) / (LEAVE - COVER);
          const loop = smooth((ride - 0.25) / 0.45) * TURN;
          const radius = Math.min(height * 0.28, width * 0.2);
          const x = width * (0.12 + 0.36 * smooth(ride / 0.3) + 0.75 * smooth((ride - 0.72) / 0.28)) + Math.sin(loop) * radius;
          const y = height * 0.72 - (1 - Math.cos(loop)) * radius - height * 0.25 * smooth((ride - 0.72) / 0.28);
          trail.push([x, y]);
          if (trail.length > 55) trail.shift();
          ['#ff5d7a', '#ff9a3a', '#ffd23f', '#6fe07a', '#6cc6f0', '#b28cff'].forEach((color, i) => {
            ctx.strokeStyle = color;
            ctx.lineWidth = 4;
            ctx.globalAlpha = 0.85;
            ctx.beginPath();
            trail.forEach(([tx, ty], k) => ctx.lineTo(tx - (trail.length - k) * 2.4, ty + (i - 2.5) * 4));
            ctx.stroke();
          });
          ctx.globalAlpha = 1;
          if (Math.random() < 0.7) sparks.burst(x, y, 2, 70, BRIGHT, { life: 0.8 });
          if (covered) sparks.step(ctx, dt);
          drawRocket(ctx, image, x, y, Math.PI / 2 - loop, 96, 1);
          ctx.restore();
        }
        if (!covered && time >= COVER) {
          covered = true;
          sparks = makeParticles(); // de rook blijft op de grond
          shaker.style.transform = '';
          onCovered();
        }
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  }

  // Punten die samen een woord vormen, passend in de breedte.
  function wordPoints(word, width, size) {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.font = `900 ${size}px Inter, sans-serif`;
    const fitted = Math.min(size, (size * width) / ctx.measureText(word).width);
    canvas.width = Math.ceil(width);
    canvas.height = Math.ceil(fitted * 1.4);
    ctx.font = `900 ${fitted}px Inter, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(word, canvas.width / 2, canvas.height / 2);
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const points = [];
    let gap = 2;
    do {
      gap += 1;
      points.length = 0;
      for (let y = 0; y < canvas.height; y += gap) for (let x = 0; x < canvas.width; x += gap) if (data[(y * canvas.width + x) * 4 + 3] > 128) points.push([x - canvas.width / 2, y - canvas.height / 2]);
    } while (points.length > 1300);
    return { points, size: gap * 0.44 };
  }

  // Het bedankje over het hele scherm. `seed` maakt elke show anders: andere
  // kleuren en andere dieren aan de parachutes.
  function thankYou({ canvas, image, word, seed, calm, withSound }) {
    const { ctx, width, height } = fit(canvas);
    const sparks = makeParticles();
    const rand = random(seed);
    for (let i = 0; i < 3; i += 1) rand();
    const colors = [...BRIGHT].sort(() => rand() - 0.5);
    const stars = Array.from({ length: 170 }, () => [rand() * width, rand() * height, 0.5 + rand() * 1.3, rand() * 6]);
    const guests = Array.from({ length: width > 700 ? 11 : 6 }, (_, i, all) => ({
      picture: paintProp(propNames[Math.floor(rand() * propNames.length)]),
      x: (i + 0.2 + rand() * 0.6) * (width / (width > 700 ? 11 : 6)),
      start: 3.4 + rand() * 7,
      speed: 46 + rand() * 40,
      color: colors[i % colors.length],
      wave: rand() * 6,
    }));
    const wordY = height * 0.27;
    const letters = wordPoints(word, Math.min(width * 0.88, 900), Math.min(150, height * 0.22));
    const BOOM = 2.5; // de raket spat open in sterretjes
    let running = true;
    let exploded = false;
    let next = 4.2;

    // Laat vonken de letters van een woord vormen.
    const spell = (fromX, fromY) => letters.points.forEach(([dx, dy], i) => sparks.add({
      x: fromX, y: fromY, toX: width / 2 + dx, toY: wordY + dy, life: Infinity, size: letters.size, color: colors[Math.floor((dx + width / 2) / width * 6) % 6] || BRIGHT[i % 6],
    }));
    // Tekent de sterrenhemel.
    const drawSky = (time) => {
      ctx.fillStyle = shade(ctx, 0, 0, 0, height, '#070720', '#1a1550', '#4a2a78');
      ctx.fillRect(0, 0, width, height);
      stars.forEach(([x, y, r, shift]) => blob(ctx, `rgba(255, 255, 255, ${0.45 + 0.4 * Math.sin(time * 2 + shift)})`, x, y, r));
    };

    if (calm) { // geen beweging: enkel het woord in sterretjes
      drawSky(0);
      letters.points.forEach(([dx, dy], i) => blob(ctx, BRIGHT[i % 6], width / 2 + dx, wordY + dy, letters.size));
      return () => {};
    }
    if (withSound) window.astrorafSound.launch(BOOM);

    let began;
    let last;
    // Tekent één beeld van het bedankje.
    const step = (now) => {
      if (!running) return;
      began ??= now;
      const time = (now - began) / 1000;
      const dt = Math.min(0.05, (now - (last ?? now)) / 1000);
      last = now;
      drawSky(time);
      if (time < BOOM) {
        const part = time / BOOM;
        // Plaats van de raket op haar weg naar boven.
        const at = (p) => [width / 2 + Math.sin(p * TURN * 1.1) * width * 0.2 * (1 - p), height * 1.1 - (height * 1.1 - wordY) * p ** 1.3];
        const [x, y] = at(part);
        const [nx, ny] = at(part + 0.01);
        for (let i = 0; i < 4; i += 1) sparks.add({ x, y, vx: (Math.random() - 0.5) * 60, vy: 90 + Math.random() * 90, life: 1.2, size: 2.4, color: colors[i] });
        sparks.step(ctx, dt);
        drawRocket(ctx, image, x, y, Math.atan2(nx - x, y - ny), Math.min(150, height * 0.2), 1.1);
      } else {
        if (!exploded) {
          exploded = true;
          sparks.burst(width / 2, wordY, 240, 420, colors, { life: 2 });
          spell(width / 2, wordY);
          if (withSound) window.astrorafSound.fireworks();
        }
        if (time > next) {
          const x = width * (0.12 + Math.random() * 0.76);
          const y = height * (0.12 + Math.random() * 0.4);
          const color = colors[Math.floor(Math.random() * 6)];
          if (Math.random() < 0.5) sparks.heart(x, y, 7 + Math.random() * 5, color);
          else sparks.burst(x, y, 70, 240, [color, '#ffffff']);
          next = time + 0.7 + Math.random() * 0.8;
        }
        guests.forEach((guest) => { // dieren en dingen die aan een parachute neerdalen
          const y = ((time - guest.start) * guest.speed) % (height + 260) - 130;
          if (time < guest.start) return;
          const size = Math.min(74 / guest.picture.height, 92 / guest.picture.width);
          const w = guest.picture.width * size;
          ctx.save();
          ctx.translate(guest.x + Math.sin(time * 1.2 + guest.wave) * 24, y);
          ctx.rotate(Math.sin(time * 1.2 + guest.wave) * 0.16);
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
          ctx.lineWidth = 1.2;
          [-30, 0, 30].forEach((dx) => { ctx.beginPath(); ctx.moveTo(dx, -50); ctx.lineTo(0, -6); ctx.stroke(); });
          ctx.fillStyle = guest.color;
          ctx.beginPath();
          ctx.arc(0, -50, 32, Math.PI, TURN);
          ctx.fill();
          ctx.drawImage(guest.picture, -w / 2, -10, w, guest.picture.height * size);
          ctx.restore();
        });
        sparks.step(ctx, dt);
      }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    return () => { running = false; };
  }

  window.astrorafShow = { superLaunch, thankYou };
})();

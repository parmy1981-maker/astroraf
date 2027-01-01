// Het landschap bij de donaties (zie donation.js): een boerderij met koeien en
// een akker van overlappende heuveltjes, op maat van het beeld getekend.
(() => {
  const HEIGHT = 328;
  const GROUND = 234; // hoogte (van boven) waarop de raket staat
  const EDGE = 42; // midden van de eerste en de laatste heuvel
  const TURN = Math.PI * 2;

  // Altijd dezelfde "willekeur", zodat de akker bij elke tekening gelijk blijft.
  function random(seed) {
    let state = seed;
    return () => {
      state = (state * 1664525 + 1013904223) % 4294967296;
      return state / 4294967296;
    };
  }

  // Maakt een leeg tekenvlak, scherp op elk scherm.
  function makeCanvas(width, height) {
    const scale = window.astrorafDraw.pixels ? 1 / 3 : Math.min(3, Math.max(2, window.devicePixelRatio || 1));
    const canvas = document.createElement('canvas');
    canvas.width = width * scale;
    canvas.height = height * scale;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    return { canvas, ctx };
  }

  // Maakt een kleurverloop van het ene punt naar het andere.
  function shade(ctx, x0, y0, x1, y1, ...colors) {
    const gradient = ctx.createLinearGradient(x0, y0, x1, y1);
    colors.forEach((color, i) => gradient.addColorStop(i / (colors.length - 1), color));
    return gradient;
  }

  // Tekent een ovaal of cirkel.
  function blob(ctx, color, x, y, rx, ry = rx, angle = 0) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, angle, 0, TURN);
    ctx.fill();
  }

  // Tekent een gevulde vorm door de gegeven punten.
  function shape(ctx, color, points) {
    ctx.fillStyle = color;
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.fill();
  }

  // Tekent een lijn door de gegeven punten.
  function line(ctx, color, thickness, points) {
    ctx.strokeStyle = color;
    ctx.lineWidth = thickness;
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
  }

  // ---------- Lucht, wei en boerderij ----------

  // Hoogte van de verre heuvels.
  const farTop = (x) => 180 - 15 * Math.sin(x / 81 + 2) - 5 * Math.sin(x / 27);
  // Hoogte van de bovenrand van de weide.
  const meadowTop = (x) => 204 - 11 * Math.sin(x / 102) - 5 * Math.sin(x / 39 + 1);

  // Kleurt het land onder een bovenrand.
  function drawLand(ctx, width, top, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, HEIGHT);
    for (let x = 0; x <= width + 4; x += 4) ctx.lineTo(x, top(x));
    ctx.lineTo(width + 4, HEIGHT);
    ctx.fill();
  }

  // Tekent een boom op de achtergrond.
  function drawTree(ctx, x, base, size) {
    ctx.fillStyle = shade(ctx, x - 4, 0, x + 4, 0, '#7a5434', '#4b301c');
    ctx.fillRect(x - size * 0.09, base - size * 0.5, size * 0.18, size * 0.5);
    [[-0.27, -0.6, 0.27], [0.27, -0.62, 0.27], [0, -0.86, 0.33], [0, -0.56, 0.3]].forEach(([dx, dy, r]) => {
      const cx = x + dx * size;
      const cy = base + dy * size;
      const leaves = ctx.createRadialGradient(cx - r * size * 0.4, cy - r * size * 0.5, 1, cx, cy, r * size);
      leaves.addColorStop(0, '#6fae5a');
      leaves.addColorStop(1, '#2c6238');
      blob(ctx, leaves, cx, cy, r * size);
    });
  }

  // Tekent de boerderij met silo.
  function drawBarn(ctx, x, base) {
    blob(ctx, 'rgba(20, 45, 25, 0.35)', x + 62, base + 1, 76, 7);
    // Silo
    ctx.fillStyle = shade(ctx, x + 97, 0, x + 125, 0, '#8d99a8', '#eef2f6', '#a4afbd', '#768293');
    ctx.fillRect(x + 97, base - 84, 28, 84);
    ctx.fillStyle = shade(ctx, x + 97, 0, x + 125, 0, '#8e2b21', '#dd6a55', '#8e2b21');
    ctx.beginPath();
    ctx.ellipse(x + 111, base - 84, 14, 15, 0, Math.PI, TURN);
    ctx.fill();
    for (let y = base - 68; y < base; y += 17) line(ctx, 'rgba(70, 82, 98, 0.45)', 1.2, [[x + 97, y], [x + 125, y]]);
    // Muren
    const wall = [[x + 4, base], [x + 4, base - 52], [x + 17, base - 74], [x + 48, base - 91], [x + 79, base - 74], [x + 92, base - 52], [x + 92, base]];
    shape(ctx, shade(ctx, x, 0, x + 92, 0, '#c9473a', '#a83227', '#8c261d'), wall);
    ctx.save();
    ctx.clip();
    for (let i = 11; i < 92; i += 7.5) line(ctx, 'rgba(80, 15, 10, 0.3)', 1, [[x + i, base], [x + i, base - 92]]);
    ctx.restore();
    // Dak
    const roof = [[x - 3, base - 48], [x + 14, base - 77], [x + 48, base - 95], [x + 82, base - 77], [x + 99, base - 48]];
    line(ctx, '#4e342a', 8, roof);
    line(ctx, '#86604d', 3, roof.map(([px, py]) => [px, py - 2]));
    // Poort, zolderluik en verlichte ramen
    const window_ = (left, top, w, h) => {
      ctx.fillStyle = '#fbf6ec';
      ctx.fillRect(left - 2.5, top - 2.5, w + 5, h + 5);
      ctx.fillStyle = shade(ctx, 0, top, 0, top + h, '#ffe9a3', '#ffc34d');
      ctx.fillRect(left, top, w, h);
      line(ctx, '#fbf6ec', 1.5, [[left + w / 2, top], [left + w / 2, top + h]]);
      line(ctx, '#fbf6ec', 1.5, [[left, top + h / 2], [left + w, top + h / 2]]);
    };
    window_(x + 41, base - 77, 14, 14);
    window_(x + 12, base - 38, 12, 15);
    window_(x + 72, base - 38, 12, 15);
    ctx.fillStyle = '#7c2219';
    ctx.fillRect(x + 32, base - 36, 32, 36);
    ctx.strokeStyle = '#fbf6ec';
    ctx.lineWidth = 3;
    ctx.strokeRect(x + 32, base - 36, 32, 36);
    line(ctx, '#fbf6ec', 2.5, [[x + 48, base - 36], [x + 48, base]]);
    line(ctx, '#fbf6ec', 2, [[x + 33, base - 35], [x + 47, base - 1]]);
    line(ctx, '#fbf6ec', 2, [[x + 63, base - 35], [x + 49, base - 1]]);
  }

  // Tekent lucht, bergen, weide en boerderij.
  function drawBackground(width) {
    const { canvas, ctx } = makeCanvas(width, HEIGHT);
    const rand = random(7);
    ctx.fillStyle = shade(ctx, 0, 0, 0, 215, '#16224f', '#2c4a94', '#6b93cf', '#efc79a', '#f9d9a4');
    ctx.fillRect(0, 0, width, HEIGHT);
    for (let i = 0; i < width / 11; i += 1) {
      blob(ctx, `rgba(255, 255, 255, ${0.35 + rand() * 0.6})`, rand() * width, rand() * 90, 0.6 + rand());
    }

    const moonX = width * 0.86;
    const glow = ctx.createRadialGradient(moonX, 42, 14, moonX, 42, 70);
    glow.addColorStop(0, 'rgba(255, 246, 214, 0.5)');
    glow.addColorStop(1, 'rgba(255, 246, 214, 0)');
    blob(ctx, glow, moonX, 42, 70);
    blob(ctx, shade(ctx, moonX - 18, 24, moonX + 18, 60, '#fffbea', '#e4d6a8'), moonX, 42, 20);
    [[-7, -5, 4.5], [6, 3, 3.5], [-3, 9, 2.8], [8, -9, 2.2]].forEach(([dx, dy, r]) => blob(ctx, 'rgba(190, 172, 120, 0.45)', moonX + dx, 42 + dy, r));

    [[0.2, 74, 1], [0.52, 50, 0.8], [0.7, 96, 0.65]].forEach(([part, y, size]) => {
      [[-24, 3, 17, 7], [0, 0, 24, 11], [24, 4, 18, 7]].forEach(([dx, dy, rx, ry]) => {
        blob(ctx, 'rgba(255, 255, 255, 0.16)', width * part + dx * size, y + dy * size, rx * size, ry * size);
      });
    });

    drawLand(ctx, width, farTop, shade(ctx, 0, 160, 0, 215, '#5b82a6', '#7f9d9f'));
    drawLand(ctx, width, meadowTop, shade(ctx, 0, 190, 0, 260, '#8cc665', '#4c8f43'));
    for (let i = 0; i < width * 0.9; i += 1) { // grassprietjes en bloemetjes
      const x = rand() * width;
      const y = meadowTop(x) + 4 + rand() * 62;
      if (i % 14 === 0) blob(ctx, i % 28 ? '#fff6d8' : '#ffd95c', x, y, 1.3);
      else line(ctx, rand() > 0.5 ? 'rgba(45, 105, 45, 0.5)' : 'rgba(175, 220, 125, 0.55)', 1, [[x, y], [x + rand() * 3 - 1.5, y - 4]]);
    }

    const barnX = width * 0.6 - 48;
    // Tekent een stuk omheining.
    const fence = (from, to) => {
      [10, 18].forEach((down) => {
        const rail = [];
        for (let x = from; x <= to; x += 4) rail.push([x, meadowTop(x) + down]);
        if (rail.length > 1) line(ctx, '#e9dcc3', 2.2, rail);
      });
      for (let x = from + 6; x < to; x += 27) line(ctx, '#fbf3e2', 3.4, [[x, meadowTop(x) + 5], [x, meadowTop(x) + 24]]);
    };
    fence(0, barnX - 8);
    fence(barnX + 134, width + 4);
    drawTree(ctx, barnX - 26, meadowTop(barnX - 26) + 10, 52);
    if (width > 480) drawTree(ctx, barnX + 154, meadowTop(barnX + 154) + 10, 46);
    drawBarn(ctx, barnX, meadowTop(barnX + 48) + 16);
    return canvas;
  }

  // ---------- Koeien ----------

  // Tekent het lijf van een koe.
  function drawCowBody(ctx) {
    line(ctx, '#e8dfd2', 2, [[9, 17], [5, 24], [6, 33]]); // staart
    blob(ctx, '#3b2c2a', 6, 35, 2, 3.4);
    [[17, '#d8cdbf'], [46, '#d8cdbf'], [13, '#fbf7f0'], [42, '#fbf7f0']].forEach(([x, color]) => {
      ctx.fillStyle = color;
      ctx.fillRect(x, 30, 5.5, 16);
      ctx.fillStyle = '#3b2c2a';
      ctx.fillRect(x, 44, 5.5, 3.6);
    });
    blob(ctx, '#f0a9a6', 36, 36, 6, 4.5);
    ctx.beginPath();
    ctx.roundRect(8, 12, 46, 25, [11, 13, 12, 11]);
    ctx.fillStyle = shade(ctx, 0, 12, 0, 37, '#ffffff', '#ddd2c4');
    ctx.fill();
    ctx.save();
    ctx.clip();
    [[17, 17, 9, 7, 0.3], [35, 32, 9, 6, -0.2], [46, 16, 8, 6, 0.4], [28, 13, 5, 4, 0]].forEach((patch) => blob(ctx, '#3b2c2a', ...patch));
    ctx.restore();
  }

  // Tekent de kop van een koe.
  function drawCowHead(ctx) {
    line(ctx, '#f3ece1', 11, [[8, 20], [17, 17]]); // hals
    line(ctx, '#d9c49a', 2.4, [[15, 9], [13, 4]]);
    line(ctx, '#d9c49a', 2.4, [[22, 9], [24, 4]]);
    blob(ctx, '#3b2c2a', 11, 12, 4.4, 2.5, 0.4);
    blob(ctx, '#3b2c2a', 27, 11, 3.6, 2.3, -0.5);
    blob(ctx, shade(ctx, 0, 6, 0, 28, '#ffffff', '#e3d9cc'), 20, 16, 7.6, 9, -0.35);
    blob(ctx, '#3b2c2a', 16, 13, 3.6, 5, -0.3);
    blob(ctx, '#f0b3ac', 24, 22, 6, 4.6, -0.2);
    blob(ctx, '#a96460', 22.4, 22, 0.9);
    blob(ctx, '#a96460', 26, 21.4, 0.9);
    blob(ctx, '#1d1513', 21.5, 13.5, 1.4);
    blob(ctx, '#ffffff', 22, 13, 0.5);
  }

  // Maakt een koe met een kop die beweegt.
  function buildCow(part, width, flipped) {
    const body = makeCanvas(78, 52);
    blob(body.ctx, 'rgba(20, 45, 25, 0.3)', 34, 48, 27, 3);
    drawCowBody(body.ctx);
    const head = makeCanvas(36, 36);
    drawCowHead(head.ctx);

    const cow = document.createElement('div');
    cow.className = `donation-cow${flipped ? ' is-flipped' : ''}`;
    cow.append(body.canvas, head.canvas);
    const x = width * part;
    cow.style.left = `${x}px`;
    cow.style.top = `${meadowTop(x + 30) - 24}px`;
    cow.style.setProperty('--wait', `${-part * 9}s`);
    cow.addEventListener('click', () => window.astrorafSound.moo());
    return cow;
  }

  // ---------- Planten ----------

  // Elke plant staat met de voet op (0, 0) en is ongeveer 14 tot 20 px hoog.
  const stem = (ctx, height, color = '#2f6b24', bend = 0) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(0, -height * 0.6, bend, -height);
    ctx.stroke();
  };
  // Tekent bloemblaadjes in een cirkel.
  const petals = (ctx, color, count, y, radius, rx, ry) => {
    for (let i = 0; i < count; i += 1) {
      const angle = (i / count) * TURN;
      blob(ctx, color, Math.cos(angle) * radius, y + Math.sin(angle) * radius, rx, ry, angle);
    }
  };
  const PLANTS = {
    carrot(ctx) {
      blob(ctx, '#f08a35', 0, -3, 3.4, 4.6);
      [-0.6, 0, 0.6].forEach((angle) => blob(ctx, '#a5dc6a', angle * 6, -10, 1.7, 5, angle));
    },
    sunflower(ctx) {
      stem(ctx, 13);
      blob(ctx, '#4d9a35', 3.5, -5, 3.6, 1.6, -0.5);
      petals(ctx, '#ffd23f', 9, -14, 4.6, 2.9, 1.7);
      blob(ctx, '#70431d', 0, -14, 3);
    },
    cabbage(ctx) {
      [[-4, -3], [4, -3], [0, -7]].forEach(([x, y]) => blob(ctx, '#7d5bb5', x, y, 5, 4.4));
      blob(ctx, '#b796e2', 0, -4, 4.6, 4.2);
      line(ctx, '#e2d2f7', 1, [[0, -1], [0, -7]]);
    },
    tomato(ctx) {
      line(ctx, '#9a7046', 1.6, [[0, 0], [0, -17]]);
      [[-2, -5], [2.5, -9], [-1.5, -13]].forEach(([x, y]) => blob(ctx, '#3d8a33', x, y, 5, 3.8));
      [[-4, -5], [3.6, -7], [-2, -11], [2, -13]].forEach(([x, y]) => {
        blob(ctx, '#e2442f', x, y, 2.3);
        blob(ctx, 'rgba(255, 255, 255, 0.65)', x - 0.7, y - 0.8, 0.7);
      });
    },
    lettuce(ctx) {
      [[-4.5, -3], [4.5, -3], [0, -1], [0, -6]].forEach(([x, y]) => blob(ctx, '#7cc144', x, y, 4.6, 3.8));
      blob(ctx, '#c3ec7f', 0, -3, 3.8, 3.2);
    },
    corn(ctx) {
      stem(ctx, 20, '#4c8f2f');
      [[-4, -7, 0.7], [4, -10, -0.7], [-3, -14, 0.8]].forEach(([x, y, angle]) => blob(ctx, '#69b33f', x, y, 1.6, 6, -angle));
      blob(ctx, '#ffd84d', 2, -11, 2.3, 4.6, 0.2);
      line(ctx, '#d9b25a', 1.2, [[-2, -23], [0, -19], [2, -23]]);
    },
    wheat(ctx) {
      [-4, 0, 4].forEach((x) => {
        line(ctx, '#c79a3c', 1.2, [[x * 0.4, 0], [x, -12]]);
        for (let i = 0; i < 4; i += 1) blob(ctx, i % 2 ? '#f5d06a' : '#e3b348', x + (i % 2 ? 1.1 : -1.1), -11 - i * 1.9, 1.2, 1.9);
      });
    },
    pumpkin(ctx) {
      blob(ctx, '#4d9a35', -7, -2, 4, 2.4, 0.3);
      [-4, 4, 0].forEach((x, i) => blob(ctx, i === 2 ? '#ff9f3d' : '#e67a1e', x, -5, 4, 5));
      line(ctx, '#4b7a2a', 2, [[0, -10], [2, -12]]);
    },
    tulip(ctx, tint) {
      stem(ctx, 11);
      blob(ctx, '#58a63e', -3, -4, 1.6, 5, -0.5);
      const color = ['#f25c8a', '#ff8f3a', '#fff0f4', '#d8453a'][tint % 4];
      [[-2, -0.3], [2, 0.3], [0, 0]].forEach(([x, angle]) => blob(ctx, color, x, -13, 2.2, 4, angle));
    },
    lavender(ctx) {
      [-5, -1.7, 1.7, 5].forEach((x) => {
        line(ctx, '#6d9a55', 1.1, [[x * 0.4, 0], [x, -9]]);
        for (let i = 0; i < 4; i += 1) blob(ctx, i % 2 ? '#a98be6' : '#8762cf', x, -9 - i * 2, 1.7 - i * 0.2, 1.4);
      });
    },
    strawberry(ctx) {
      [[-4, -5], [4, -5], [0, -8]].forEach(([x, y]) => blob(ctx, '#4d9f3a', x, y, 4, 3));
      [[-4, -1.5], [2.5, -1]].forEach(([x, y]) => {
        shape(ctx, '#e5324a', [[x - 2.6, y - 2], [x + 2.6, y - 2], [x, y + 3]]);
        blob(ctx, '#e5324a', x, y - 1.6, 2.6, 1.6);
      });
      blob(ctx, '#ffffff', 5, -8, 1.8);
      blob(ctx, '#ffd23f', 5, -8, 0.8);
    },
    berry(ctx) {
      [[-4, -5], [4, -5], [0, -9]].forEach(([x, y]) => blob(ctx, '#2f7d45', x, y, 5.4, 5));
      [[-5, -6], [-1, -4], [4, -7], [1, -11], [6, -3]].forEach(([x, y]) => blob(ctx, '#5877e0', x, y, 1.7));
    },
    poppy(ctx) {
      stem(ctx, 12, '#4d8a35', 1.5);
      [[-1.5, -12], [4, -12], [1.2, -15]].forEach(([x, y]) => blob(ctx, '#ee4433', x, y, 3, 2.7));
      blob(ctx, '#2b1a1a', 1.3, -12.6, 1.5);
    },
    daisy(ctx) {
      stem(ctx, 9);
      petals(ctx, '#ffffff', 8, -10, 3, 2, 1.1);
      blob(ctx, '#ffc93c', 0, -10, 1.8);
    },
    mushroom(ctx) {
      [[-3, 1], [4, 0.7]].forEach(([x, size]) => {
        ctx.fillStyle = '#f7ecd9';
        ctx.fillRect(x - 1.5 * size, -6 * size, 3 * size, 6 * size);
        ctx.fillStyle = '#d93c35';
        ctx.beginPath();
        ctx.ellipse(x, -6 * size, 5.5 * size, 5 * size, 0, Math.PI, TURN);
        ctx.fill();
        [[-2.5, -8], [1, -9.4], [3, -7.4]].forEach(([dx, y]) => blob(ctx, '#ffffff', x + dx * size, y * size, 0.9 * size));
      });
    },
    grape(ctx) {
      line(ctx, '#8a6540', 2, [[0, 0], [0, -15]]);
      line(ctx, '#8a6540', 1.2, [[-9, -13], [9, -13]]);
      [[-6, -14], [0, -16], [6, -14]].forEach(([x, y]) => blob(ctx, '#5daa3f', x, y, 4, 2.8));
      [-5, 5].forEach((x) => [[-1.4, -10], [1.4, -10], [0, -8], [0, -6]].forEach(([dx, y]) => blob(ctx, '#7a3fa0', x + dx, y, 1.7)));
    },
    reed(ctx) {
      [[-3, -15], [1, -19], [4, -13]].forEach(([x, y]) => {
        line(ctx, '#5b9a3e', 1.4, [[x * 0.4, 0], [x, y]]);
        blob(ctx, '#7a4a25', x, y, 1.5, 3.4);
      });
    },
  };

  const DRY = '#d3b07a';
  const DEAD = [
    (ctx) => { // verdorde bloem met hangende kop
      ctx.strokeStyle = DRY;
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(-1, -9, 0, -17, 6, -11);
      ctx.stroke();
      blob(ctx, '#7d5a35', -2.6, -5, 3, 1.2, 0.8);
      petals(ctx, '#b98f52', 6, -9, 2, 1.8, 1);
      blob(ctx, '#4d3320', 6.4, -9, 2.7, 2.2);
    },
    (ctx) => { // kale struik
      [[-7, -9], [-3, -13], [2, -14], [7, -8]].forEach(([x, y]) => {
        line(ctx, '#c9a57c', 1.5, [[0, 0], [x * 0.5, y * 0.55], [x, y]]);
        line(ctx, '#c9a57c', 1.1, [[x * 0.5, y * 0.55], [x * 0.5 + 3, y * 0.85]]);
      });
    },
    (ctx) => { // droog gras
      [-6, -3.5, -1, 1.5, 4, 6.5].forEach((x, i) => line(ctx, i % 2 ? '#e6c583' : '#bf9a5e', 1.3, [[x * 0.35, 0], [x * 0.7, -6], [x, -9 - (i % 3)]]));
    },
    (ctx) => { // geknakte stengel
      line(ctx, '#d6b276', 1.9, [[0, 0], [0.5, -10], [6, -5]]);
      blob(ctx, '#ab8450', -2.5, -6, 3.6, 1.1, 0.9);
      blob(ctx, '#ab8450', 3, -2, 3.4, 1, 0.5);
    },
    (ctx) => { // verwelkte krop
      [[-4, -2, 0.3], [4, -2, -0.3], [0, -4, 0]].forEach(([x, y, angle]) => blob(ctx, '#a5834c', x, y, 4.6, 2.2, angle));
      blob(ctx, '#c9a867', 0, -2.4, 3, 1.7);
    },
    (ctx) => { // tuimelkruid
      ctx.strokeStyle = '#d0ab72';
      ctx.lineWidth = 0.9;
      for (let i = 0; i < 5; i += 1) {
        ctx.beginPath();
        ctx.ellipse(0, -5, 5.6, 2 + i * 0.8, i * 0.65, 0, TURN);
        ctx.stroke();
      }
    },
  ];

  // Zet een willekeurige plant neer: dood of in bloei.
  function putPlant(ctx, rand, kinds, x, y, grown, scale = 1) {
    const kind = kinds[Math.floor(rand() * kinds.length)];
    const size = (0.85 + rand() * 0.4) * scale;
    const extra = Math.floor(rand() * 1000);
    if (!grown && extra % 100 > 82) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((rand() - 0.5) * 0.2);
    const tall = grown ? size : size * 1.3;
    ctx.scale(extra % 2 ? tall : -tall, tall);
    blob(ctx, grown ? 'rgba(15, 50, 18, 0.4)' : 'rgba(35, 18, 10, 0.45)', 1, 0.5, 7, 2.2);
    if (grown) PLANTS[kind](ctx, extra);
    else DEAD[extra % DEAD.length](ctx);
    ctx.restore();
  }

  // ---------- De akker: heuvels, een vallei met een beek en terrassen ----------

  // Plaatsen zijn een deel van de breedte; `half` is de halve breedte.
  // Op de eerste en de laatste heuvel staat de raket, die liggen dus vast.
  const WIDE = {
    valley: 0.49,
    back: [
      { at: 0, half: 0.115, top: GROUND, look: 'rows', plants: ['carrot', 'lettuce'] },
      { at: 0.215, half: 0.15, top: 253, look: 'meadow', plants: ['poppy', 'daisy', 'tulip', 'mushroom'] },
      { at: 0.36, half: 0.082, top: 229, look: 'rows', plants: ['sunflower', 'corn'] },
      { at: 0.67, half: 0.115, top: 241, look: 'terraces', plants: ['grape'] },
      { at: 0.81, half: 0.12, top: 256, look: 'meadow', plants: ['berry', 'daisy', 'tulip', 'berry'] },
      { at: 1, half: 0.11, top: GROUND, look: 'rows', plants: ['sunflower', 'pumpkin', 'corn'] },
    ],
    front: [
      { at: 0.1, half: 0.12, top: 281, look: 'terraces', plants: ['strawberry', 'cabbage'] },
      { at: 0.29, half: 0.125, top: 272, look: 'rows', plants: ['wheat'] },
      { at: 0.72, half: 0.125, top: 283, look: 'meadow', plants: ['lavender', 'lavender', 'poppy'] },
      { at: 0.905, half: 0.12, top: 274, look: 'rows', plants: ['tomato', 'cabbage', 'pumpkin'] },
    ],
    trees: [[0.262, 256, 'apple', 1], [0.432, 306, 'willow', 0.72], [0.742, 262, 'blossom', 0.95], [0.028, 312, 'pine', 0.6], [0.572, 304, 'giant', 0.8], [0.865, 296, 'pear', 0.6]],
  };
  const NARROW = {
    valley: 0.56,
    back: [
      { at: 0, half: 0.24, top: GROUND, look: 'rows', plants: ['carrot', 'sunflower'] },
      { at: 0.35, half: 0.2, top: 252, look: 'meadow', plants: ['poppy', 'daisy', 'tulip'] },
      { at: 1, half: 0.26, top: GROUND, look: 'rows', plants: ['sunflower', 'pumpkin', 'corn'] },
    ],
    front: [
      { at: 0.2, half: 0.27, top: 280, look: 'terraces', plants: ['strawberry', 'cabbage', 'wheat'] },
      { at: 0.88, half: 0.24, top: 284, look: 'meadow', plants: ['lavender', 'tomato', 'berry'] },
    ],
    trees: [[0.4, 268, 'apple', 0.65], [0.72, 292, 'giant', 0.7], [0.06, 316, 'pine', 0.5]],
  };

  // Tekent een heuvel met zijn planten.
  function drawHill(ctx, rand, hill, grown) {
    const { center, top, half, look, plants } = hill;
    const depth = 150;
    // Hoogte van de heuvel op deze plaats.
    const topAt = (x) => top + depth * (1 - Math.sqrt(1 - Math.min(1, ((x - center) / half) ** 2)));
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(center, top + depth, half, depth, 0, 0, TURN);
    ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
    ctx.shadowBlur = 12;
    const light = ctx.createRadialGradient(center - half * 0.35, top + 4, 4, center, top + 60, half * 1.5);
    const tints = {
      rows: grown ? ['#8ccf58', '#4f9a3a', '#2a5f27'] : ['#a87850', '#74492c', '#432818'],
      meadow: grown ? ['#b5e06c', '#74b548', '#3f7a34'] : ['#b99a68', '#8a6a42', '#553b22'],
      terraces: grown ? ['#9bd46a', '#5ba648', '#2f6a34'] : ['#b5805c', '#83523a', '#4e2d1f'],
    }[look];
    tints.forEach((color, i) => light.addColorStop(i / 2, color));
    ctx.fillStyle = light;
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.clip();

    const dark = grown ? 'rgba(22, 66, 24, 0.5)' : 'rgba(40, 20, 10, 0.5)';
    const bright = grown ? 'rgba(200, 240, 140, 0.35)' : 'rgba(225, 178, 128, 0.35)';
    if (look === 'rows') { // voren die vanaf de top uitwaaieren
      for (let i = -8; i <= 8; i += 1) {
        const start = center + i * half * 0.105;
        const end = center + i * half * 0.3;
        [[0, dark, 5], [4, bright, 2.5]].forEach(([offset, color, thickness]) => {
          ctx.strokeStyle = color;
          ctx.lineWidth = thickness;
          ctx.beginPath();
          ctx.moveTo(start + offset * 0.5, top - 2);
          ctx.quadraticCurveTo(start + (end - start) * 0.65 + offset, top + 30, end + offset, top + 125);
          ctx.stroke();
        });
      }
    } else if (look === 'terraces') { // trappen rond de heuvel
      for (let i = 1; i < 6; i += 1) {
        [[0, dark, 5], [-3.5, bright, 2]].forEach(([offset, color, thickness]) => {
          ctx.strokeStyle = color;
          ctx.lineWidth = thickness;
          ctx.beginPath();
          ctx.ellipse(center, top + i * 19 + depth * 0.55 + offset, half * 1.04, depth * 0.55, 0, Math.PI, TURN);
          ctx.stroke();
        });
      }
    } else if (!grown) { // gebarsten, droge weide
      for (let i = 0; i < half / 7; i += 1) {
        const x = center + (rand() * 2 - 1) * half;
        const y = topAt(x) + 8 + rand() * 60;
        line(ctx, 'rgba(60, 36, 18, 0.5)', 1.1, [[x, y], [x + 6, y + 3], [x + 9, y + 9], [x + 16, y + 11]]);
        line(ctx, 'rgba(60, 36, 18, 0.5)', 1, [[x + 6, y + 3], [x + 12, y]]);
      }
    } else {
      for (let i = 0; i < half * 1.4; i += 1) {
        const x = center + (rand() * 2 - 1) * half;
        const y = topAt(x) + 3 + rand() * 80;
        line(ctx, rand() > 0.5 ? 'rgba(50, 110, 40, 0.5)' : 'rgba(215, 245, 150, 0.6)', 1, [[x, y], [x + rand() * 3 - 1.5, y - 5]]);
      }
    }

    // Kluiten en steentjes
    for (let i = 0; i < half * 4; i += 1) {
      const x = center + (rand() * 2 - 1) * half;
      const y = topAt(x) + rand() * 100;
      const size = 0.5 + rand() * 1.7;
      if (grown) blob(ctx, rand() > 0.5 ? 'rgba(25, 75, 28, 0.35)' : 'rgba(195, 240, 130, 0.35)', x, y, size, size * 0.7);
      else blob(ctx, rand() > 0.5 ? 'rgba(38, 20, 11, 0.45)' : 'rgba(205, 155, 105, 0.4)', x, y, size * 1.2, size * 0.8);
      if (!grown && i % 60 === 0) {
        blob(ctx, 'rgba(30, 16, 9, 0.5)', x + 1, y + 1.6, 3.6, 2.5);
        blob(ctx, '#a99b8b', x, y, 3.4, 2.5);
        blob(ctx, '#cfc4b5', x - 0.8, y - 0.8, 1.6, 1);
      }
    }
    ctx.lineWidth = 5; // lichtrand langs de top
    ctx.strokeStyle = grown ? 'rgba(200, 245, 140, 0.45)' : 'rgba(235, 190, 140, 0.4)';
    ctx.beginPath();
    ctx.ellipse(center, top + depth, half, depth, 0, Math.PI * 1.2, Math.PI * 1.62);
    ctx.stroke();
    ctx.restore();

    const loose = look === 'meadow' ? 9 : 2;
    for (let row = 0; row < 4; row += 1) {
      for (let x = center - half * 0.74 + (row % 2) * 10; x < center + half * 0.76; x += 20) {
        const px = x + (rand() - 0.5) * loose;
        putPlant(ctx, rand, plants, px, topAt(px) + 13 + row * 21 + (rand() - 0.5) * loose, grown);
      }
    }
  }

  // De vallei: een vlakke akker met rijen naar de horizon en een kronkelende beek.
  function drawValley(ctx, rand, width, middle, grown) {
    // Hoogte van de bodem van de vallei.
    const floor = (x) => 257 + 4 * Math.sin(x / 47);
    drawLand(ctx, width, floor, shade(ctx, 0, 255, 0, HEIGHT, ...(grown ? ['#a9d96a', '#4d9640'] : ['#a37c54', '#5b3a24'])));
    for (let i = -9; i <= 9; i += 1) {
      line(ctx, grown ? 'rgba(30, 90, 30, 0.4)' : 'rgba(50, 27, 14, 0.45)', 3, [[middle + i * 13, 260], [middle + i * 34, HEIGHT]]);
    }
    // Eén oever van de beek.
    const bank = (side, grow) => {
      const points = [];
      for (let y = 256; y <= HEIGHT + 4; y += 3) {
        const near = (y - 256) / (HEIGHT - 256);
        points.push([middle + Math.sin(near * 5.5) * (7 + near * 15) + side * (5 + near * 27 + grow), y]);
      }
      return points;
    };
    // Tekent de beek tussen de twee oevers.
    const stream = (color, grow) => shape(ctx, color, [...bank(-1, grow), ...bank(1, grow).reverse()]);
    stream(grown ? '#d8c58c' : '#4a2e1c', 3.5);
    stream(grown ? shade(ctx, 0, 255, 0, HEIGHT, '#a9dcf5', '#3f8fce') : shade(ctx, 0, 255, 0, HEIGHT, '#b0916b', '#8d6d4b'), 0);
    for (let i = 0; i < 12; i += 1) {
      const near = 0.12 + rand() * 0.85;
      const y = 256 + near * (HEIGHT - 256);
      const x = middle + Math.sin(near * 5.5) * (7 + near * 15) + (rand() - 0.5) * (6 + near * 24);
      const size = 0.5 + near;
      if (grown) line(ctx, 'rgba(255, 255, 255, 0.65)', 1.2, [[x - 4 * size, y], [x + 4 * size, y]]);
      else line(ctx, 'rgba(70, 45, 25, 0.7)', 1.1, [[x - 5 * size, y - 2], [x, y], [x + 1, y + 4 * size], [x + 6 * size, y + 5 * size]]);
    }
    if (grown) { // waterlelies en een eendje
      [[0.62, -7], [0.88, 9]].forEach(([near, dx]) => {
        const x = middle + Math.sin(near * 5.5) * (7 + near * 15) + dx;
        const y = 256 + near * (HEIGHT - 256);
        blob(ctx, '#3f9142', x, y, 5.5, 2.4);
        blob(ctx, '#ffc2dc', x, y - 1.8, 2.4, 1.8);
      });
      const x = middle + Math.sin(0.76 * 5.5) * 18.4 + 2;
      blob(ctx, '#ffffff', x, 309, 5.5, 3.2);
      blob(ctx, '#ffffff', x + 4.5, 304.5, 2.5);
      blob(ctx, '#f39a2b', x + 7.4, 305, 1.7, 0.9);
      blob(ctx, '#222222', x + 5.2, 304, 0.5);
    }
    [bank(-1, 6), bank(1, 6)].forEach((points) => {
      for (let i = 5; i < points.length; i += 5) putPlant(ctx, rand, ['reed', 'reed', 'daisy', 'tulip'], ...points[i], grown, 0.5 + i / 48);
    });
    // Houten brugje, op de voorgrond van de vallei
    const bridgeX = middle + Math.sin(0.3 * 5.5) * 11.5;
    ctx.strokeStyle = '#6b472a';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(bridgeX - 23, 281);
    ctx.quadraticCurveTo(bridgeX, 269, bridgeX + 23, 281);
    ctx.stroke();
    ctx.strokeStyle = '#a87a4d';
    ctx.lineWidth = 2;
    [-2, -12].forEach((up) => {
      ctx.beginPath();
      ctx.moveTo(bridgeX - 23, 281 + up);
      ctx.quadraticCurveTo(bridgeX, 269 + up, bridgeX + 23, 281 + up);
      ctx.stroke();
    });
    [[-21, 279], [-7, 274.5], [7, 274.5], [21, 279]].forEach(([dx, y]) => line(ctx, '#a87a4d', 2, [[bridgeX + dx, y], [bridgeX + dx, y - 12]]));
  }

  // Kiest de indeling: breed scherm of gsm.
  const layoutFor = (width) => (width > 600 ? WIDE : NARROW);

  // Tekent de volledige akker: dor of begroeid.
  function drawField(width, grown) {
    const { canvas, ctx } = makeCanvas(width, HEIGHT);
    const rand = random(21);
    const layout = layoutFor(width);
    drawValley(ctx, rand, width, width * layout.valley, grown);
    [...layout.back, ...layout.front].forEach((hill) => {
      const center = hill.at === 0 ? EDGE : hill.at === 1 ? width - EDGE : hill.at * width;
      drawHill(ctx, rand, { ...hill, center, half: hill.half * width }, grown);
    });
    return canvas;
  }

  // ---------- Bomen: eerst dood, en ze groeien op als de raket voorbijkomt ----------

  const TREE_WIDTH = 100;
  const TREE_HEIGHT = 104;

  // Tekent een boomstam.
  function drawTrunk(ctx, light, dark, height, thickness) {
    shape(ctx, shade(ctx, -thickness, 0, thickness, 0, light, dark), [[-thickness * 1.5, 0], [-thickness * 0.7, -height * 0.4], [-thickness * 0.5, -height], [thickness * 0.5, -height], [thickness * 0.7, -height * 0.4], [thickness * 1.5, 0]]);
  }

  // Tekent de kruin van een boom.
  function drawCrown(ctx, light, dark, puffs) {
    puffs.forEach(([x, y, r]) => {
      const leaves = ctx.createRadialGradient(x - r * 0.4, y - r * 0.5, 1, x, y, r);
      leaves.addColorStop(0, light);
      leaves.addColorStop(1, dark);
      blob(ctx, leaves, x, y, r);
    });
  }

  const PUFFS = [[-22, -48, 17], [22, -49, 17], [-13, -68, 18], [14, -69, 18], [0, -52, 20], [0, -80, 15]];
  const FRUIT = [[-26, -46], [-12, -58], [4, -46], [18, -60], [28, -47], [-15, -74], [8, -78], [2, -63]];
  const TREES = {
    apple(ctx) {
      drawTrunk(ctx, '#8d6340', '#55371f', 42, 6);
      drawCrown(ctx, '#86c95c', '#33773a', PUFFS);
      FRUIT.forEach(([x, y]) => {
        blob(ctx, '#e23b30', x, y, 3.4);
        blob(ctx, 'rgba(255, 255, 255, 0.7)', x - 1, y - 1.2, 1);
      });
    },
    pear(ctx) {
      drawTrunk(ctx, '#8d6340', '#55371f', 42, 6);
      drawCrown(ctx, '#a8d957', '#4b8a35', PUFFS);
      FRUIT.forEach(([x, y]) => {
        blob(ctx, '#ffe066', x, y, 3.3);
        blob(ctx, '#ffe066', x, y - 3.6, 1.9, 2.4);
      });
    },
    blossom(ctx) {
      drawTrunk(ctx, '#7c5345', '#472c28', 44, 5.5);
      drawCrown(ctx, '#ffe3ee', '#e98bb0', PUFFS);
      FRUIT.forEach(([x, y], i) => blob(ctx, i % 2 ? '#ffffff' : '#fff3b8', x, y, 2.4));
    },
    willow(ctx) {
      drawTrunk(ctx, '#8b7048', '#574126', 52, 6);
      drawCrown(ctx, '#b4dc72', '#5b9440', [[-15, -66, 18], [15, -66, 18], [0, -76, 19]]);
      for (let i = -7; i <= 7; i += 1) {
        ctx.strokeStyle = i % 2 ? '#8cc255' : '#6fa845';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(i * 3.6, -72 + Math.abs(i) * 1.4);
        ctx.quadraticCurveTo(i * 6.2, -58, i * 5.8, -20 - (Math.abs(i * 7) % 5) * 4);
        ctx.stroke();
      }
    },
    pine(ctx) {
      drawTrunk(ctx, '#7a5434', '#4b301c', 20, 5);
      [[-14, 30, 34], [-36, 24, 30], [-56, 17, 28]].forEach(([y, half, height]) => {
        shape(ctx, shade(ctx, -half, 0, half, 0, '#4f9d62', '#1f5a3b'), [[-half, y], [0, y - height], [half, y], [half * 0.4, y + 3], [-half * 0.4, y + 3]]);
      });
    },
    giant(ctx) { // reuzenzonnebloem
      line(ctx, '#3f7f2c', 5, [[0, 0], [2, -36], [0, -66]]);
      blob(ctx, '#5bab3f', -13, -26, 13, 5, 0.5);
      blob(ctx, '#5bab3f', 15, -38, 13, 5, -0.5);
      petals(ctx, '#f7b52c', 14, -72, 16, 8, 3.8);
      petals(ctx, '#ffd84a', 11, -72, 13, 7, 3.6);
      blob(ctx, '#6d411c', 0, -72, 10.5);
      petals(ctx, '#a06a33', 10, -72, 6.5, 1.2, 1.2);
    },
  };

  // Tekent een kale boom.
  function drawDeadTree(ctx, kind) {
    if (kind === 'giant') {
      ctx.strokeStyle = '#a58355';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(-3, -30, -4, -72, 16, -48);
      ctx.stroke();
      blob(ctx, '#7d5d36', -9, -22, 10, 2.6, 0.9);
      blob(ctx, '#7d5d36', 5, -32, 9, 2.6, -1);
      for (let i = 0; i < 9; i += 1) blob(ctx, '#94713e', 17 + Math.cos(i * 0.7) * 7, -43 + Math.sin(i * 0.7) * 6, 4.5, 1.8, i * 0.7 + 0.4);
      blob(ctx, '#4a3120', 17, -43, 7, 6);
      return;
    }
    // Tekent een tak, met daaraan weer kleinere takken.
    const branch = (x, y, angle, length, thickness) => {
      const endX = x + Math.sin(angle) * length;
      const endY = y - Math.cos(angle) * length;
      line(ctx, '#33241d', thickness + 1.4, [[x, y], [endX, endY]]);
      line(ctx, '#8b7261', thickness, [[x, y], [endX, endY]]);
      if (thickness < 1.3) return;
      const bend = (Math.abs(Math.round(endX * 7 + endY * 3)) % 10) / 40;
      branch(endX, endY, angle - 0.5 - bend, length * 0.74, thickness * 0.62);
      branch(endX, endY, angle + 0.38 + bend, length * 0.8, thickness * 0.62);
    };
    branch(0, 0, kind === 'willow' ? 0.12 : -0.06, 30, 7);
    if (kind !== 'pine') [[-20, -36], [17, -45]].forEach(([x, y]) => blob(ctx, '#b0793a', x, y, 2.6, 1.5, 0.6)); // laatste blaadjes
  }

  // Maakt de bomen die groeien als de raket voorbijkomt.
  function buildTrees(width) {
    return layoutFor(width).trees.map(([at, base, kind, size], i) => {
      const tree = document.createElement('div');
      tree.className = 'donation-tree';
      tree.style.left = `${width * at}px`;
      tree.style.top = `${base}px`;
      tree.style.setProperty('--wait', `${-i * 1.3}s`);
      [drawDeadTree, TREES[kind]].forEach((paint) => {
        const { canvas, ctx } = makeCanvas(TREE_WIDTH * size, TREE_HEIGHT * size);
        ctx.scale(size, size);
        ctx.translate(TREE_WIDTH / 2, TREE_HEIGHT - 4);
        blob(ctx, 'rgba(20, 30, 12, 0.35)', 2, 0, 17, 3.5);
        paint(ctx, kind);
        canvas.style.left = `${(-TREE_WIDTH / 2) * size}px`;
        tree.append(canvas);
      });
      return { tree, x: width * at };
    });
  }

  // Tekent de parachute.
  function buildParachute() {
    const { canvas, ctx } = makeCanvas(84, 70);
    [4, 24, 42, 60, 80].forEach((x) => line(ctx, 'rgba(245, 240, 230, 0.9)', 1.1, [[x, 31], [42, 69]]));
    const edges = [3, 17, 33, 51, 67, 81];
    edges.slice(1).forEach((right, i) => {
      const left = edges[i];
      ctx.fillStyle = shade(ctx, 0, 2, 0, 34, ...(i % 2 ? ['#ffffff', '#d9d2c8'] : ['#f36a50', '#b93424']));
      ctx.beginPath();
      ctx.moveTo(42, 2);
      ctx.bezierCurveTo(42 + (left - 42) * 0.75, 3, left, 14, left, 31);
      ctx.quadraticCurveTo((left + right) / 2, 25, right, 31);
      ctx.bezierCurveTo(right, 14, 42 + (right - 42) * 0.75, 3, 42, 2);
      ctx.fill();
    });
    return canvas;
  }

  // Tekent alles op maat van `scene` en geeft terug hoe hoog de grond
  // ligt, met een functie die de bomen links van `x` laat groeien.
  function drawLandscape(scene, bareLayer, grownLayer, treeLayer) {
    const width = scene.clientWidth;
    const cows = width > 600 ? [[0.15, false], [0.31, true], [0.42, false], [0.8, true]] : [[0.17, false], [0.77, true]];
    bareLayer.replaceChildren(
      drawBackground(width),
      ...cows.map(([part, flipped]) => buildCow(part, width, flipped)),
      drawField(width, false),
    );
    grownLayer.replaceChildren(drawField(width, true));
    const trees = buildTrees(width);
    treeLayer.replaceChildren(...trees.map(({ tree }) => tree));
    return {
      ground: scene.clientHeight - GROUND,
      grow: (position) => trees.forEach(({ tree, x }) => tree.classList.toggle('is-grown', position >= x)),
    };
  }

  // Ook gebruikt door de andere werelden, zie donation-world.js.
  window.astrorafDraw = {
    pixels: false, random, makeCanvas, shade, blob, shape, line, petals, PLANTS, drawBarn, drawBackground, drawField, drawCowBody, drawCowHead,
  };
  window.astrorafFarm = { drawLandscape, buildParachute, rocket: "foto's/Raket.png" };
})();

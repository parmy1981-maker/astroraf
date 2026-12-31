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

  function makeCanvas(width, height) {
    const scale = Math.min(3, Math.max(2, window.devicePixelRatio || 1));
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

  function shade(ctx, x0, y0, x1, y1, ...colors) {
    const gradient = ctx.createLinearGradient(x0, y0, x1, y1);
    colors.forEach((color, i) => gradient.addColorStop(i / (colors.length - 1), color));
    return gradient;
  }

  function blob(ctx, color, x, y, rx, ry = rx, angle = 0) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, angle, 0, TURN);
    ctx.fill();
  }

  function shape(ctx, color, points) {
    ctx.fillStyle = color;
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.fill();
  }

  function line(ctx, color, thickness, points) {
    ctx.strokeStyle = color;
    ctx.lineWidth = thickness;
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
  }

  // ---------- Lucht, wei en boerderij ----------

  const farTop = (x) => 180 - 15 * Math.sin(x / 81 + 2) - 5 * Math.sin(x / 27);
  const meadowTop = (x) => 204 - 11 * Math.sin(x / 102) - 5 * Math.sin(x / 39 + 1);

  function drawLand(ctx, width, top, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, HEIGHT);
    for (let x = 0; x <= width + 4; x += 4) ctx.lineTo(x, top(x));
    ctx.lineTo(width + 4, HEIGHT);
    ctx.fill();
  }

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

  function buildCow(part, width, flipped) {
    const body = makeCanvas(78, 52);
    let { ctx } = body;
    blob(ctx, 'rgba(20, 45, 25, 0.3)', 34, 48, 27, 3);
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

    const head = makeCanvas(36, 36);
    ({ ctx } = head);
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

  // ---------- De akker: overlappende heuveltjes met voren ----------

  const CROPS = [
    (ctx, x, y) => { // wortel
      blob(ctx, '#f08a35', x, y + 1, 3.6, 4.6);
      [-0.6, 0, 0.6].forEach((angle) => blob(ctx, '#a5dc6a', x + angle * 6, y - 6, 1.7, 5, angle));
    },
    (ctx, x, y) => { // zonnebloem
      line(ctx, '#2f6b24', 2, [[x, y + 6], [x, y - 3]]);
      for (let i = 0; i < 9; i += 1) blob(ctx, '#ffd23f', x + Math.cos(i * 0.698) * 4.6, y - 5 + Math.sin(i * 0.698) * 4.6, 2.9, 1.7, i * 0.698);
      blob(ctx, '#70431d', x, y - 5, 3);
    },
    (ctx, x, y) => { // rode kool
      [[-4, 1], [4, 1], [0, -3]].forEach(([dx, dy]) => blob(ctx, '#7d5bb5', x + dx, y + dy, 5, 4.4));
      blob(ctx, '#b796e2', x, y, 4.6, 4.2);
      line(ctx, '#e2d2f7', 1, [[x, y + 3], [x, y - 3]]);
    },
    (ctx, x, y) => { // tomaten
      blob(ctx, '#2f7a2a', x, y - 2, 6.5, 5.5);
      [[-3, 0], [3.4, -1], [0.4, 3]].forEach(([dx, dy]) => {
        blob(ctx, '#e2442f', x + dx, y + dy, 2.9);
        blob(ctx, 'rgba(255, 255, 255, 0.65)', x + dx - 0.9, y + dy - 1, 0.8);
      });
    },
    (ctx, x, y) => { // sla
      [[-4.5, 0], [4.5, 0], [0, 2.4], [0, -3]].forEach(([dx, dy]) => blob(ctx, '#7cc144', x + dx, y + dy, 4.6, 3.8));
      blob(ctx, '#c3ec7f', x, y, 3.8, 3.2);
    },
  ];

  function drawHill(ctx, rand, hill, grown) {
    const { center, top, half, kind } = hill;
    const depth = 150;
    const topAt = (x) => top + depth * (1 - Math.sqrt(1 - Math.min(1, ((x - center) / half) ** 2)));
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(center, top + depth, half, depth, 0, 0, TURN);
    ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
    ctx.shadowBlur = 12;
    const light = ctx.createRadialGradient(center - half * 0.35, top + 4, 4, center, top + 60, half * 1.5);
    (grown ? ['#8ccf58', '#4f9a3a', '#2a5f27'] : ['#a87850', '#74492c', '#432818'])
      .forEach((color, i) => light.addColorStop(i / 2, color));
    ctx.fillStyle = light;
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.clip();

    // Voren die vanaf de top uitwaaieren: een donkere geul met een lichte rand
    for (let i = -8; i <= 8; i += 1) {
      const start = center + i * half * 0.105;
      const end = center + i * half * 0.3;
      const furrow = (offset, color, thickness) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = thickness;
        ctx.beginPath();
        ctx.moveTo(start + offset * 0.5, top - 2);
        ctx.quadraticCurveTo(start + (end - start) * 0.65 + offset, top + 30, end + offset, top + 125);
        ctx.stroke();
      };
      furrow(0, grown ? 'rgba(22, 66, 24, 0.55)' : 'rgba(40, 20, 10, 0.55)', 5);
      furrow(4, grown ? 'rgba(180, 230, 120, 0.3)' : 'rgba(215, 165, 115, 0.3)', 2.5);
    }

    // Kluiten, steentjes en strootjes
    for (let i = 0; i < half * 5; i += 1) {
      const x = center + (rand() * 2 - 1) * half;
      const y = topAt(x) + rand() * 100;
      const size = 0.5 + rand() * 1.7;
      if (grown) blob(ctx, rand() > 0.5 ? 'rgba(25, 75, 28, 0.4)' : 'rgba(195, 240, 130, 0.35)', x, y, size, size * 0.7);
      else blob(ctx, rand() > 0.5 ? 'rgba(38, 20, 11, 0.45)' : 'rgba(205, 155, 105, 0.4)', x, y, size * 1.2, size * 0.8);
      if (!grown && i % 45 === 0) {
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

    if (!grown) return;
    for (let row = 0; row < 4; row += 1) {
      for (let x = center - half * 0.72 + (row % 2) * 11; x < center + half * 0.74; x += 22) {
        const y = topAt(x) + 9 + row * 23 + rand() * 4;
        blob(ctx, 'rgba(15, 50, 18, 0.4)', x + 1, y + 5.5, 7, 2.6);
        CROPS[kind % CROPS.length](ctx, x + rand() * 3, y);
      }
    }
  }

  function drawField(width, grown) {
    const { canvas, ctx } = makeCanvas(width, HEIGHT);
    const rand = random(21);
    const count = Math.max(2, Math.round((width - EDGE * 2) / 132));
    const gap = (width - EDGE * 2) / count;
    for (let i = 0; i <= count; i += 1) {
      const isEnd = i === 0 || i === count;
      drawHill(ctx, rand, { center: EDGE + i * gap, top: GROUND + (isEnd ? 0 : (i % 2) * 11 - 3), half: gap * 0.8, kind: i }, grown);
    }
    for (let i = 0; i <= count + 1; i += 1) {
      drawHill(ctx, rand, { center: EDGE + (i - 0.5) * gap, top: 274 + ((i + 1) % 3) * 6 - 6, half: gap * 0.76, kind: i + 2 }, grown);
    }
    return canvas;
  }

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

  // Tekent alles op maat van `scene` en geeft terug hoe hoog de grond ligt.
  function drawLandscape(scene, bareLayer, grownLayer) {
    const width = scene.clientWidth;
    const cows = width > 600 ? [[0.15, false], [0.31, true], [0.42, false], [0.8, true]] : [[0.17, false], [0.77, true]];
    bareLayer.replaceChildren(
      drawBackground(width),
      ...cows.map(([part, flipped]) => buildCow(part, width, flipped)),
      drawField(width, false),
    );
    grownLayer.replaceChildren(drawField(width, true));
    return { ground: scene.clientHeight - GROUND };
  }

  window.astrorafFarm = { drawLandscape, buildParachute, rocket: "foto's/Raket.png" };
})();

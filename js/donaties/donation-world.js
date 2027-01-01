// De plaatsen na de boerderij (zie donation.js): bij elk doel komt er één bij.
// Het begint gewoon en wordt hoe langer hoe gekker. Na de laatste plaats is
// elke volgende een willekeurige mengeling van alles.
(() => {
  const {
    random, makeCanvas, shade, blob, shape, line, petals, PLANTS, drawBarn, drawBackground, drawField, drawCowBody, drawCowHead,
  } = window.astrorafDraw;
  const WIDTH = 900;
  const HEIGHT = 328;
  const PAD = { x: WIDTH - 42, y: 234 }; // hier landt de raket
  const TURN = Math.PI * 2;

  // Tekent een rechthoek met ronde hoeken.
  function box(ctx, color, x, y, w, h, radius = 3) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, radius);
    ctx.fill();
  }
  // Tekent een gebogen lijn.
  function curve(ctx, color, thickness, x0, y0, cx, cy, x1, y1) {
    ctx.strokeStyle = color;
    ctx.lineWidth = thickness;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(cx, cy, x1, y1);
    ctx.stroke();
  }
  // Tekent een oog.
  function eye(ctx, x, y, size = 1.6) {
    blob(ctx, '#ffffff', x, y, size * 1.7);
    blob(ctx, '#1d1513', x + size * 0.4, y, size);
  }
  // Tekent een lachende mond.
  function smile(ctx, x, y, size, color = '#3a1d1d') {
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1, size * 0.3);
    ctx.beginPath();
    ctx.arc(x, y, size, 0.2, Math.PI - 0.2);
    ctx.stroke();
  }
  // Zet tekst op de tekening.
  function text(ctx, words, x, y, size, color) {
    ctx.fillStyle = color;
    ctx.font = `800 ${size}px Inter, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(words, x, y);
  }
  // Tekent een astronautenhelm.
  function helmet(ctx, x, y, r) {
    blob(ctx, 'rgba(190, 225, 255, 0.35)', x, y, r);
    ctx.strokeStyle = '#eef4fb';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TURN);
    ctx.stroke();
    curve(ctx, 'rgba(255, 255, 255, 0.8)', 2, x - r * 0.65, y, x - r * 0.6, y - r * 0.6, x, y - r * 0.7);
  }
  // Tekent een volledige koe.
  const cow = (ctx) => {
    ctx.save();
    ctx.translate(-34, -48);
    drawCowBody(ctx);
    ctx.translate(43, -2);
    drawCowHead(ctx);
    ctx.restore();
  };

  // ---------- Dieren en dingen ----------
  // [breedte, hoogte, tekening]: de voet staat op (0, 0), in het midden.

  const PROPS = {
    acacia: [130, 92, (ctx) => {
      curve(ctx, '#5d4028', 7, 0, 0, 3, -30, -4, -52);
      curve(ctx, '#5d4028', 4, 0, -30, 14, -48, 28, -58);
      curve(ctx, '#5d4028', 4, -2, -40, -18, -52, -30, -60);
      [['#4d6b2c', 0], ['#7d9a3f', -4]].forEach(([color, up]) => [[-32, -64, 28, 9], [6, -72, 36, 11], [36, -62, 24, 8]].forEach(([x, y, rx, ry]) => blob(ctx, color, x, y + up, rx, ry)));
    }],
    giraffe: [64, 116, (ctx) => {
      [-14, -6, 8, 15].forEach((x, i) => box(ctx, i % 2 ? '#e2b25a' : '#c9953f', x, -42, 5, 42));
      line(ctx, '#c9953f', 2, [[-18, -52], [-24, -34]]);
      shape(ctx, '#eec06a', [[8, -58], [20, -46], [25, -98], [16, -100]]);
      blob(ctx, '#eec06a', 0, -50, 21, 12);
      blob(ctx, '#eec06a', 25, -102, 10, 5.5, 0.3);
      [[-12, -52, 5, 4], [-1, -46, 5, 4], [2, -57, 5, 3], [12, -50, 4, 4], [17, -64, 3, 4], [19, -76, 2.6, 4], [20, -88, 2.2, 3]].forEach((spot) => blob(ctx, '#9a5a28', ...spot));
      [18, 23].forEach((x) => { line(ctx, '#9a5a28', 2, [[x, -105], [x, -112]]); blob(ctx, '#5a3218', x, -113, 2); });
      eye(ctx, 24, -104, 1.1);
    }],
    elephant: [100, 66, (ctx) => {
      [-24, -10, 10, 20].forEach((x, i) => box(ctx, i % 2 ? '#8d95a3' : '#757d8c', x, -26, 11, 26));
      blob(ctx, '#8d95a3', 0, -38, 32, 21);
      blob(ctx, '#99a1af', 31, -44, 16, 15);
      curve(ctx, '#99a1af', 8, 42, -40, 50, -20, 42, -8);
      blob(ctx, '#7b8392', 22, -44, 11, 15, 0.2);
      blob(ctx, '#d7a5ab', 22, -43, 7, 10, 0.2);
      curve(ctx, '#fffbe8', 3.4, 40, -34, 47, -28, 50, -32);
      curve(ctx, '#757d8c', 2.4, -31, -42, -40, -32, -36, -22);
      eye(ctx, 36, -49, 1.3);
    }],
    lion: [66, 44, (ctx) => {
      [-18, -10, 6, 13].forEach((x) => box(ctx, '#d79a45', x, -16, 6, 16));
      curve(ctx, '#d79a45', 3, -20, -20, -32, -26, -28, -36);
      blob(ctx, '#8a4a1e', -28, -37, 3.6);
      blob(ctx, '#e5ad58', -2, -22, 20, 10);
      for (let i = 0; i < 12; i += 1) blob(ctx, '#9a5522', 18 + Math.cos(i * 0.524) * 11, -28 + Math.sin(i * 0.524) * 11, 5.5);
      blob(ctx, '#efbd6c', 18, -28, 10);
      [14, 23].forEach((x) => eye(ctx, x, -30, 1.2));
      blob(ctx, '#5a2f1c', 18.5, -25.5, 2, 1.4);
      smile(ctx, 18.5, -25, 3.4);
    }],
    palm: [110, 116, (ctx) => {
      curve(ctx, '#7c5a36', 9, 0, 0, -8, -45, 6, -84);
      for (let i = 1; i < 8; i += 1) line(ctx, '#5f4225', 1.6, [[-6 + i * 0.4, -i * 11], [3 + i * 0.4, -i * 11 - 2]]);
      [[-46, -70], [-38, -100], [-8, -112], [30, -108], [50, -80], [36, -58], [-26, -56]].forEach(([x, y], i) => {
        curve(ctx, i % 2 ? '#2f8440' : '#49a352', 9, 6, -86, 6 + x * 0.5, -100 + (y + 90) * 0.2, 6 + x, y);
        curve(ctx, '#8fd06a', 1.4, 6, -87, 6 + x * 0.5, -101 + (y + 90) * 0.2, 6 + x, y);
      });
      [[0, -82], [9, -80], [5, -76]].forEach(([x, y]) => blob(ctx, '#6b4224', x, y, 5));
    }],
    crocodile: [104, 30, (ctx) => {
      shape(ctx, '#4d7f3a', [[-50, -3], [-20, -16], [14, -17], [16, -2], [-20, 0]]);
      box(ctx, '#5c9145', 6, -17, 42, 8, 4);
      box(ctx, '#4d7f3a', 8, -8, 38, 6, 3);
      for (let i = 0; i < 7; i += 1) shape(ctx, '#ffffff', [[16 + i * 4.4, -9], [20 + i * 4.4, -9], [18 + i * 4.4, -4.5]]);
      for (let i = 0; i < 9; i += 1) shape(ctx, '#39622b', [[-38 + i * 5, -8 - Math.min(i, 5) * 1.6], [-33 + i * 5, -8 - Math.min(i, 5) * 1.7], [-35 + i * 5, -14 - Math.min(i, 5) * 1.7]]);
      blob(ctx, '#5c9145', 12, -19, 5);
      eye(ctx, 13, -20, 1.6);
      [-14, 4].forEach((x) => box(ctx, '#39622b', x, -4, 9, 5));
    }],
    parrot: [32, 40, (ctx) => {
      shape(ctx, '#2f73d9', [[-4, -8], [4, -8], [1, 6], [-3, 6]]);
      blob(ctx, '#e23d32', 0, -16, 8, 12);
      blob(ctx, '#ffd23f', -4, -14, 4, 8, 0.2);
      blob(ctx, '#2f73d9', -5, -9, 3, 6, 0.2);
      blob(ctx, '#e23d32', 1, -29, 7);
      blob(ctx, '#ffffff', 3, -29, 3.6);
      blob(ctx, '#1d1513', 3.4, -29.5, 1.4);
      curve(ctx, '#3a3230', 4, 7, -30, 12, -29, 9, -24);
    }],
    frog: [34, 26, (ctx) => {
      blob(ctx, '#4fae3f', 0, -8, 13, 8);
      [-11, 11].forEach((x) => blob(ctx, '#3e9232', x, -4, 6, 4));
      [-6, 6].forEach((x) => { blob(ctx, '#4fae3f', x, -17, 5); eye(ctx, x, -18, 1.8); });
      smile(ctx, 0, -11, 6);
      blob(ctx, '#d4efac', 0, -4, 7, 4);
    }],
    monkey: [40, 66, (ctx) => { // hangt aan een liaan
      line(ctx, '#3f7d35', 3, [[4, -66], [4, -34]]);
      curve(ctx, '#6e4527', 4, 0, -24, 8, -34, 4, -46);
      curve(ctx, '#6e4527', 3, -6, -8, -20, -4, -16, -18);
      blob(ctx, '#7f5230', 0, -16, 8, 11);
      blob(ctx, '#e3b98a', 1, -14, 4.6, 7);
      [-4, 5].forEach((x) => box(ctx, '#6e4527', x - 2, -8, 4, 9));
      [-9, 9].forEach((x) => blob(ctx, '#e3b98a', x, -31, 3.4));
      blob(ctx, '#7f5230', 0, -31, 9);
      blob(ctx, '#e3b98a', 0, -29, 6.4);
      [-2.6, 2.6].forEach((x) => blob(ctx, '#1d1513', x, -31, 1.3));
      smile(ctx, 0, -28.5, 2.6);
    }],
    penguin: [32, 42, (ctx) => {
      [-5, 5].forEach((x) => blob(ctx, '#f39a2b', x, -1, 5, 2.2));
      blob(ctx, '#232a3d', 0, -18, 11, 17);
      blob(ctx, '#ffffff', 0, -14, 7.5, 12);
      [[-11, 0.35], [11, -0.35]].forEach(([x, angle]) => blob(ctx, '#232a3d', x, -17, 3, 9, angle));
      blob(ctx, '#232a3d', 0, -32, 8.5);
      [-3.4, 3.4].forEach((x) => { blob(ctx, '#ffffff', x, -32, 3); blob(ctx, '#111111', x, -32, 1.3); });
      shape(ctx, '#f39a2b', [[-3, -29], [3, -29], [0, -25]]);
      box(ctx, '#e2443c', -8, -26, 16, 3.6, 2);
      box(ctx, '#e2443c', 3, -25, 4, 10, 2);
    }],
    igloo: [96, 52, (ctx) => {
      ctx.fillStyle = shade(ctx, -40, 0, 40, 0, '#ffffff', '#bcd6ee');
      ctx.beginPath();
      ctx.arc(0, 0, 42, Math.PI, TURN);
      ctx.fill();
      [-12, -24, -34].forEach((y, i) => line(ctx, '#a4c3e0', 1.4, [[-40 + i * 7, y], [40 - i * 7, y]]));
      [[-28, 0], [-14, -12], [6, -12], [24, 0], [0, -24], [18, -24], [30, -12]].forEach(([x, y]) => line(ctx, '#a4c3e0', 1.4, [[x, y], [x, y - 11]]));
      ctx.fillStyle = '#cfe2f4';
      ctx.beginPath();
      ctx.arc(22, 0, 19, Math.PI, TURN);
      ctx.fill();
      ctx.fillStyle = '#ffb84d';
      ctx.beginPath();
      ctx.arc(22, 0, 12.5, Math.PI, TURN);
      ctx.fill();
    }],
    snowman: [40, 62, (ctx) => {
      [[0, -12, 14], [0, -31, 10.5], [0, -46, 8]].forEach(([x, y, r]) => blob(ctx, shade(ctx, -r, y, r, y, '#ffffff', '#c9dcee'), x, y, r));
      box(ctx, '#22252f', -10, -53, 20, 3);
      box(ctx, '#22252f', -6.5, -62, 13, 10);
      [-2.6, 2.6].forEach((x) => blob(ctx, '#1d1d25', x, -48, 1.2));
      shape(ctx, '#f0842c', [[0, -46], [0, -43], [9, -44]]);
      line(ctx, '#6b472a', 2, [[-9, -33], [-19, -42]]);
      line(ctx, '#6b472a', 2, [[9, -33], [19, -40]]);
      [-34, -29].forEach((y) => blob(ctx, '#1d1d25', 0, y, 1.3));
    }],
    whale: [84, 50, (ctx) => { // spuitende walvis
      [-1, 1].forEach((side) => curve(ctx, '#bfe3fa', 4, -10, -24, -10 + side * 4, -48, -10 + side * 14, -38));
      ctx.fillStyle = shade(ctx, 0, -28, 0, 0, '#4576a8', '#2c5380');
      ctx.beginPath();
      ctx.moveTo(-38, 0);
      ctx.bezierCurveTo(-38, -34, 10, -30, 24, -8);
      ctx.lineTo(28, 0);
      ctx.fill();
      shape(ctx, '#4576a8', [[24, 0], [30, -20], [22, -28], [33, -26], [42, -30], [37, -20], [36, 0]]);
      eye(ctx, -26, -11, 1.5);
      smile(ctx, -28, -7, 5, '#1d3a5c');
    }],
    atomium: [116, 124, (ctx) => {
      const balls = [[0, -14], [-38, -38], [38, -38], [0, -58], [-38, -80], [38, -80], [0, -108], [-16, -36], [16, -84]];
      [[0, 1], [0, 2], [1, 4], [2, 5], [4, 6], [5, 6], [3, 0], [3, 6], [3, 1], [3, 5], [3, 2], [3, 4], [7, 0], [8, 6]].forEach(([a, b]) => line(ctx, '#9eabba', 3.4, [balls[a], balls[b]]));
      line(ctx, '#8391a2', 3, [[-38, -38], [-26, 0]]);
      line(ctx, '#8391a2', 3, [[38, -38], [26, 0]]);
      box(ctx, '#8391a2', -10, -5, 20, 5);
      balls.forEach(([x, y]) => {
        const metal = ctx.createRadialGradient(x - 4, y - 4, 1, x, y, 11);
        metal.addColorStop(0, '#ffffff');
        metal.addColorStop(0.5, '#c3ced9');
        metal.addColorStop(1, '#6f7e90');
        blob(ctx, metal, x, y, 11);
      });
    }],
    tram: [128, 54, (ctx) => {
      line(ctx, '#3a4152', 2, [[-10, -40], [0, -51], [12, -40]]);
      box(ctx, shade(ctx, 0, -40, 0, 0, '#ffd44d', '#e8a91c'), -60, -40, 120, 34, 8);
      box(ctx, '#f7f3e8', -60, -17, 120, 5, 0);
      [-52, -33, -14, 5, 24, 43].forEach((x, i) => {
        box(ctx, '#29405f', x, -34, 14, 14, 2);
        if (i % 2) { blob(ctx, '#f1c6a0', x + 7, -25, 4); blob(ctx, i === 3 ? '#e2443c' : '#5a3b24', x + 7, -28.5, 4, 2); }
      });
      [-40, -24, 24, 40].forEach((x) => { blob(ctx, '#2a2f3b', x, -4, 5); blob(ctx, '#8d97a6', x, -4, 2); });
    }],
    frituur: [82, 72, (ctx) => {
      box(ctx, '#f4efe2', -34, -40, 68, 40, 2);
      for (let i = 0; i < 8; i += 1) box(ctx, i % 2 ? '#ffffff' : '#d8342c', -38 + i * 9.5, -46, 9.5, 12, 2);
      box(ctx, '#5b3a24', -26, -31, 40, 17, 2);
      blob(ctx, '#f1c6a0', -8, -22, 5);
      box(ctx, '#ffffff', -13, -31, 10, 5, 2);
      box(ctx, '#c59b62', -30, -14, 48, 4, 1);
      box(ctx, '#d8342c', 20, -30, 10, 30, 2);
      text(ctx, 'FRIET', -4, -3, 9, '#d8342c');
      shape(ctx, '#d8342c', [[-10, -60], [10, -60], [6, -46], [-6, -46]]);
      [-8, -4, 0, 4, 8].forEach((x, i) => box(ctx, i % 2 ? '#ffd84d' : '#f2bd31', x - 1.8, -70 + (i % 3) * 2, 3.6, 13, 1));
    }],
    rat: [52, 28, (ctx) => {
      curve(ctx, '#d99aa0', 2.4, -14, -5, -30, 0, -24, -14);
      blob(ctx, '#7d7a86', -2, -9, 15, 9);
      blob(ctx, '#8b8894', 14, -12, 8, 6, 0.2);
      blob(ctx, '#d99aa0', 9, -19, 4.4);
      blob(ctx, '#e2443c', 22, -10, 1.8);
      eye(ctx, 15, -14, 1.2);
      [-9, 6].forEach((x) => blob(ctx, '#d99aa0', x, -1, 4, 1.6));
      shape(ctx, '#ffd84d', [[20, -4], [30, -9], [30, 0]]);
    }],
    duck: [40, 34, (ctx) => {
      blob(ctx, '#ffd02e', 0, -9, 15, 9);
      shape(ctx, '#ffd02e', [[-12, -12], [-20, -19], [-6, -16]]);
      blob(ctx, '#ffdb57', 7, -23, 8.5);
      blob(ctx, '#f2b81c', -2, -10, 7, 4.5, -0.2);
      blob(ctx, '#f0772b', 17, -21, 5, 2.4);
      blob(ctx, '#1d1513', 9.5, -25, 1.6);
      blob(ctx, '#ffffff', 10, -25.6, 0.6);
    }],
    toilet: [44, 54, (ctx) => {
      box(ctx, '#e8eef4', -18, -50, 16, 26, 3);
      box(ctx, '#aebac8', -14, -46, 8, 3, 1);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(4, -22, 16, 14, 0, 0, Math.PI);
      ctx.fill();
      box(ctx, '#e8eef4', -4, -12, 14, 12, 3);
      blob(ctx, '#d5dee8', 4, -22, 17, 4.6);
      blob(ctx, '#7fc7ea', 4, -22, 12, 2.6);
      blob(ctx, '#ffd02e', 5, -25, 5, 3.4);
      blob(ctx, '#ffd02e', 8, -29, 3);
    }],
    eyes: [30, 16, (ctx) => {
      [-6, 6].forEach((x) => { blob(ctx, '#f7e84d', x, -8, 5, 5.6); blob(ctx, '#101010', x, -8, 1.6, 4.4); });
    }],
    fish: [40, 26, (ctx) => {
      shape(ctx, '#ff7a2f', [[-10, -12], [-19, -20], [-19, -4]]);
      blob(ctx, '#ff8f3a', 0, -12, 13, 8.5);
      [-4, 5].forEach((x) => box(ctx, '#ffffff', x - 1.5, -19.5, 3.4, 15, 1.7));
      eye(ctx, 9, -14, 1.4);
    }],
    bluefish: [44, 30, (ctx) => {
      shape(ctx, '#ffd23f', [[-11, -14], [-21, -23], [-21, -5]]);
      blob(ctx, '#3f7fe0', 0, -14, 14, 10);
      curve(ctx, '#1b2b57', 3, -10, -18, 2, -26, 8, -8);
      eye(ctx, 8, -17, 1.5);
    }],
    octopus: [80, 74, (ctx) => { // met hoge hoed
      for (let i = -3; i <= 3; i += 1) curve(ctx, i % 2 ? '#b2479c' : '#cc5bb4', 7, i * 6, -26, i * 13, -14, i * 9 + (i < 0 ? -6 : 6), -3);
      blob(ctx, '#d86bc0', 0, -38, 21, 19);
      [-7, 7].forEach((x) => eye(ctx, x, -38, 2.8));
      smile(ctx, 0, -31, 5);
      box(ctx, '#22252f', -15, -58, 30, 4);
      box(ctx, '#22252f', -10, -74, 20, 18, 2);
      box(ctx, '#e2443c', -10, -62, 20, 4, 0);
    }],
    angler: [70, 50, (ctx) => {
      curve(ctx, '#5b6a86', 2, 4, -34, 18, -52, 30, -38);
      blob(ctx, 'rgba(255, 240, 140, 0.35)', 30, -36, 10);
      blob(ctx, '#fff3a0', 30, -36, 4);
      shape(ctx, '#33415f', [[-20, -18], [-33, -30], [-33, -6]]);
      blob(ctx, '#3f4f72', 0, -18, 23, 17);
      shape(ctx, '#101726', [[23, -20], [4, -14], [21, -6]]);
      [[8, -15], [13, -17], [18, -18]].forEach(([x, y]) => shape(ctx, '#ffffff', [[x, y], [x + 4, y - 1], [x + 2, y + 6]]));
      eye(ctx, 8, -26, 2.2);
    }],
    chest: [48, 40, (ctx) => {
      box(ctx, '#8a5a2e', -20, -18, 40, 18, 2);
      box(ctx, '#6f4522', -20, -34, 40, 10, 5);
      [-14, -5, 4, 13, -9, 9, 0].forEach((x, i) => blob(ctx, i % 3 ? '#ffd23f' : '#ffe98a', x, -20 - (i % 2) * 3, 4.4));
      blob(ctx, '#e2443c', -2, -26, 3);
      box(ctx, '#ffd23f', -3, -14, 6, 7, 1);
    }],
    rover: [80, 60, (ctx) => {
      [-22, 0, 22].forEach((x) => { blob(ctx, '#2b2f3a', x, -8, 8); blob(ctx, '#8f99a8', x, -8, 3.4); });
      box(ctx, '#d9dee6', -26, -28, 50, 14, 3);
      box(ctx, '#3c5f9e', -34, -34, 34, 4, 1);
      line(ctx, '#aeb8c6', 3, [[16, -28], [16, -48]]);
      box(ctx, '#eef1f5', 8, -56, 18, 10, 2);
      [13, 21].forEach((x) => blob(ctx, '#1d2a44', x, -51, 2.6));
      line(ctx, '#aeb8c6', 2.4, [[24, -22], [36, -26], [38, -14]]);
    }],
    alien: [40, 58, (ctx) => { // met een ijsje
      [-4, 4].forEach((x) => box(ctx, '#5fbf4a', x - 2, -12, 4, 12, 2));
      blob(ctx, '#6fd257', 0, -19, 8, 11);
      curve(ctx, '#6fd257', 3.4, 6, -22, 15, -20, 14, -27);
      blob(ctx, '#7fe066', 0, -40, 14, 11);
      [-6, 0, 6].forEach((x) => eye(ctx, x, -42, 1.9));
      smile(ctx, 0, -36, 4);
      [-7, 7].forEach((x) => { line(ctx, '#5fbf4a', 2, [[x * 0.7, -49], [x, -55]]); blob(ctx, '#ffd23f', x, -56, 2.4); });
      shape(ctx, '#d99b52', [[11, -30], [18, -30], [14.5, -20]]);
      blob(ctx, '#ff9ecb', 14.5, -32, 4.6);
    }],
    ufo: [90, 46, (ctx) => {
      blob(ctx, 'rgba(160, 230, 255, 0.75)', 0, -26, 17, 15);
      blob(ctx, '#7fe066', 0, -26, 6, 7);
      [-2.4, 2.4].forEach((x) => blob(ctx, '#1d1513', x, -28, 1.4));
      blob(ctx, shade(ctx, 0, -24, 0, -4, '#e9eef5', '#7a879b'), 0, -14, 40, 10);
      [-28, -14, 0, 14, 28].forEach((x, i) => blob(ctx, ['#ff5d5d', '#ffd23f', '#6fe07a'][i % 3], x, -11 + Math.abs(x) * -0.05, 3));
    }],
    lollipop: [54, 100, (ctx) => {
      box(ctx, '#fff7ee', -2.5, -62, 5, 62, 2);
      blob(ctx, '#ff5fa2', 0, -74, 24);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 5;
      ctx.beginPath();
      for (let i = 0; i < 60; i += 1) ctx.lineTo(Math.cos(i * 0.26) * i * 0.37, -74 + Math.sin(i * 0.26) * i * 0.37);
      ctx.stroke();
    }],
    cane: [44, 76, (ctx) => {
      // Tekent een zuurstok.
      const cane = () => { ctx.beginPath(); ctx.moveTo(-8, 0); ctx.lineTo(-8, -52); ctx.arc(3, -56, 11, Math.PI, TURN); ctx.lineTo(14, -48); };
      ctx.lineWidth = 9;
      ctx.strokeStyle = '#ffffff';
      cane();
      ctx.stroke();
      ctx.save();
      ctx.lineCap = 'butt';
      ctx.setLineDash([7, 7]);
      ctx.strokeStyle = '#e5344a';
      cane();
      ctx.stroke();
      ctx.restore();
    }],
    cupcake: [56, 62, (ctx) => {
      shape(ctx, '#6cc6e8', [[-20, -24], [20, -24], [14, 0], [-14, 0]]);
      [-12, -4, 4, 12].forEach((x) => line(ctx, '#3f9cc2', 1.6, [[x * 1.2, -23], [x * 0.9, -1]]));
      [[0, -28, 23, 9], [0, -38, 17, 8], [0, -47, 10, 7]].forEach((puff) => blob(ctx, '#ffc4de', ...puff));
      blob(ctx, '#e5344a', 0, -55, 5);
      [[-12, -30, '#ffd23f'], [8, -29, '#6fe07a'], [-4, -39, '#6cc6e8'], [9, -40, '#e5344a']].forEach(([x, y, color]) => box(ctx, color, x, y, 5, 2, 1));
      [-6, 6].forEach((x) => blob(ctx, '#1d1513', x, -15, 1.8));
      smile(ctx, 0, -13, 4);
    }],
    gummy: [34, 44, (ctx) => {
      const jelly = 'rgba(235, 60, 80, 0.88)';
      [-7, 7].forEach((x) => { blob(ctx, jelly, x, -5, 6, 5); blob(ctx, jelly, x * 1.5, -18, 4.4, 5.5); blob(ctx, jelly, x, -39, 4); });
      blob(ctx, jelly, 0, -15, 10.5, 11.5);
      blob(ctx, jelly, 0, -31, 9.5);
      blob(ctx, 'rgba(255, 255, 255, 0.5)', -4, -34, 2.4, 3.4);
      [-3, 4].forEach((x) => blob(ctx, '#7a1020', x, -31, 1.3));
    }],
    cookiehouse: [86, 80, (ctx) => {
      box(ctx, '#b9733a', -30, -40, 60, 40, 2);
      shape(ctx, '#a05c2a', [[-40, -38], [0, -74], [40, -38]]);
      line(ctx, '#ffffff', 5, [[-39, -38], [0, -73], [39, -38]]);
      for (let i = -3; i <= 3; i += 1) blob(ctx, ['#e5344a', '#6fe07a', '#ffd23f'][(i + 3) % 3], i * 10, -38 - (3 - Math.abs(i)) * 8.5, 3.4);
      box(ctx, '#7a431c', -8, -24, 16, 24, 7);
      [-20, 20].forEach((x) => { box(ctx, '#ffe9a3', x - 6, -30, 12, 12, 2); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.strokeRect(x - 6, -30, 12, 12); });
    }],
    trex: [96, 96, (ctx) => { // met feestbril
      shape(ctx, '#4f9f52', [[-44, -22], [-8, -50], [6, -22]]);
      [-6, 8].forEach((x) => { blob(ctx, '#458c48', x, -20, 9, 13); box(ctx, '#458c48', x - 4, -14, 9, 14, 3); blob(ctx, '#458c48', x + 4, -2, 8, 3); });
      blob(ctx, '#5bb05e', 2, -42, 17, 22, 0.2);
      blob(ctx, '#d6efb0', 8, -38, 8, 14, 0.2);
      box(ctx, '#5bb05e', 0, -86, 42, 19, 8);
      box(ctx, '#4f9f52', 6, -69, 32, 8, 4);
      for (let i = 0; i < 6; i += 1) shape(ctx, '#ffffff', [[12 + i * 5, -69], [16 + i * 5, -69], [14 + i * 5, -64]]);
      curve(ctx, '#458c48', 4, 14, -50, 24, -50, 22, -42);
      [[12, '#ff4fa0'], [28, '#ffd23f']].forEach(([x, color]) => { blob(ctx, color, x, -80, 7, 6); blob(ctx, '#2b1d3a', x, -80, 4.6, 4); });
      line(ctx, '#ff4fa0', 2.4, [[18, -80], [22, -80]]);
    }],
    bronto: [150, 118, (ctx) => {
      curve(ctx, '#6f86d6', 12, -34, -34, -62, -30, -70, -8);
      [-28, -12, 14, 26].forEach((x, i) => box(ctx, i % 2 ? '#7f97e6' : '#6379c4', x, -28, 13, 28, 4));
      blob(ctx, '#7f97e6', 0, -40, 40, 23);
      curve(ctx, '#7f97e6', 17, 30, -48, 58, -60, 48, -96);
      blob(ctx, '#8ea5f0', 54, -101, 16, 10, 0.1);
      [[-18, -52, 6], [0, -56, 7], [16, -48, 5], [-4, -38, 5]].forEach(([x, y, r]) => blob(ctx, '#ffd23f', x, y, r, r * 0.8));
      eye(ctx, 56, -104, 1.9);
      smile(ctx, 60, -99, 5);
      box(ctx, '#e2443c', 36, -118, 22, 9, 4);
    }],
    disco: [60, 80, (ctx) => {
      line(ctx, '#c4ccd8', 1.6, [[0, -80], [0, -44]]);
      const colors = ['#ff6fb1', '#ffe066', '#7fe0ff', '#b28cff', '#ffffff', '#8df0a0'];
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, -24, 22, 0, TURN);
      ctx.clip();
      for (let y = 0; y < 8; y += 1) for (let x = 0; x < 8; x += 1) box(ctx, colors[(x * 5 + y * 3) % 6], -23 + x * 6, -47 + y * 6, 5, 5, 0.5);
      ctx.restore();
      blob(ctx, 'rgba(255, 255, 255, 0.35)', -7, -32, 8, 6);
    }],
    speaker: [44, 64, (ctx) => {
      box(ctx, '#23202e', -18, -60, 36, 60, 4);
      [[-20, 12], [-45, 8]].forEach(([y, r]) => { blob(ctx, '#4b4560', 0, y, r); blob(ctx, '#ff4fa0', 0, y, r * 0.62); blob(ctx, '#23202e', 0, y, r * 0.3); });
    }],
    spacecow: [96, 74, (ctx) => {
      cow(ctx);
      box(ctx, '#e6ebf2', -20, -47, 22, 13, 4);
      box(ctx, '#e2443c', -16, -43, 6, 5, 1);
      helmet(ctx, 29, -36, 18);
    }],
    divecow: [96, 74, (ctx) => {
      cow(ctx);
      box(ctx, '#ffd23f', -18, -48, 24, 11, 5);
      helmet(ctx, 29, -36, 18);
      [[42, -60, 3], [46, -68, 2]].forEach(([x, y, r]) => blob(ctx, 'rgba(255, 255, 255, 0.7)', x, y, r));
    }],
    cow: [90, 60, cow],
    cheese: [66, 48, (ctx) => {
      shape(ctx, '#ffd95c', [[-30, -14], [28, -38], [30, 0], [-30, 0]]);
      shape(ctx, '#ffe891', [[-30, -14], [28, -38], [18, -42], [-30, -18]]);
      [[-12, -8, 4], [8, -14, 6], [22, -26, 4], [20, -6, 3.4]].forEach(([x, y, r]) => blob(ctx, '#e0ab2e', x, y, r));
      [-4, 5].forEach((x) => eye(ctx, x - 14, -13, 1.3));
    }],
    milk: [50, 88, (ctx) => {
      box(ctx, shade(ctx, -20, 0, 20, 0, '#ffffff', '#cfdcec'), -20, -62, 40, 62, 2);
      shape(ctx, '#3f7fe0', [[-20, -62], [20, -62], [12, -80], [-12, -80]]);
      box(ctx, '#2c62b8', -12, -86, 24, 7, 1);
      box(ctx, '#3f7fe0', -20, -18, 40, 10, 0);
      text(ctx, 'MELK', 0, -44, 12, '#3f7fe0');
      [-7, 7].forEach((x) => blob(ctx, '#1d1513', x, -34, 2.2));
      smile(ctx, 0, -31, 5);
    }],
    egg: [36, 44, (ctx) => {
      blob(ctx, shade(ctx, -13, 0, 13, 0, '#fff4e2', '#e4c39c'), 0, -18, 13, 17.5);
      [-4.5, 4.5].forEach((x) => eye(ctx, x, -21, 1.6));
      blob(ctx, '#7a2f2f', 0, -12, 3.4, 4);
      line(ctx, '#5a3b24', 1.6, [[-8, -28], [-2, -26]]);
      line(ctx, '#5a3b24', 1.6, [[8, -28], [2, -26]]);
    }],
    broccoli: [70, 74, (ctx) => {
      shape(ctx, '#a9cf74', [[-9, 0], [9, 0], [13, -34], [-13, -34]]);
      [[-18, -40, 13], [18, -40, 13], [0, -44, 15], [-10, -56, 13], [11, -56, 13], [0, -62, 11]].forEach(([x, y, r]) => { blob(ctx, '#3b8a3b', x, y, r); blob(ctx, '#5bb04d', x - 3, y - 4, r * 0.55); });
      [-4, 5].forEach((x) => blob(ctx, '#1d1513', x, -22, 1.7));
      smile(ctx, 0.5, -19, 3.4);
    }],
    jam: [48, 58, (ctx) => {
      box(ctx, 'rgba(215, 40, 70, 0.9)', -19, -44, 38, 44, 7);
      box(ctx, '#ffffff', -19, -31, 38, 17, 0);
      text(ctx, 'JAM', 0, -18, 12, '#c22745');
      box(ctx, '#f3ead7', -21, -53, 42, 10, 3);
      [-12, -4, 4, 12].forEach((x) => box(ctx, '#e2443c', x - 2, -53, 4, 10, 0));
    }],
    clock: [62, 58, (ctx) => { // smeltende klok
      ctx.fillStyle = '#d9a441';
      ctx.beginPath();
      ctx.moveTo(-27, -34);
      ctx.bezierCurveTo(-27, -62, 27, -62, 27, -32);
      ctx.bezierCurveTo(28, -8, 22, 2, 17, -4);
      ctx.bezierCurveTo(12, -20, 2, -14, -4, -10);
      ctx.bezierCurveTo(-18, -8, -27, -16, -27, -34);
      ctx.fill();
      blob(ctx, '#fff7e2', 0, -34, 20, 17);
      [0, 1, 2, 3, 4, 5, 6, 7].forEach((i) => blob(ctx, '#3a2b1c', Math.cos(i * 0.785) * 16, -34 + Math.sin(i * 0.785) * 13, 1.3));
      line(ctx, '#3a2b1c', 2.2, [[0, -34], [0, -45]]);
      line(ctx, '#3a2b1c', 2.2, [[0, -34], [9, -28]]);
    }],
    sock: [44, 54, (ctx) => {
      ctx.lineWidth = 15;
      ctx.strokeStyle = '#e2443c';
      ctx.beginPath();
      ctx.moveTo(-6, -44);
      ctx.lineTo(-6, -14);
      ctx.quadraticCurveTo(-5, -8, 10, -8);
      ctx.stroke();
      box(ctx, '#ffffff', -14, -53, 16, 9, 3);
      [-38, -28].forEach((y) => box(ctx, '#ffd23f', -13.5, y, 15, 4, 0));
      blob(ctx, '#ffffff', 12, -8, 6, 7);
    }],
    bath: [90, 60, (ctx) => {
      [[-22, -34, 9], [-8, -37, 11], [8, -36, 10], [22, -34, 9]].forEach(([x, y, r]) => blob(ctx, '#ffffff', x, y, r));
      blob(ctx, '#ffd02e', 4, -43, 8, 6);
      blob(ctx, '#ffd02e', 9, -51, 5);
      blob(ctx, '#f0772b', 14, -50, 3, 1.5);
      ctx.fillStyle = shade(ctx, 0, -32, 0, 0, '#ffffff', '#b8cbe0');
      ctx.beginPath();
      ctx.moveTo(-40, -32);
      ctx.lineTo(40, -32);
      ctx.bezierCurveTo(38, 0, 20, -5, 0, -5);
      ctx.bezierCurveTo(-20, -5, -38, 0, -40, -32);
      ctx.fill();
      box(ctx, '#dfe9f3', -43, -35, 86, 6, 3);
      [-22, 22].forEach((x) => blob(ctx, '#d9a441', x, -2, 5, 3.4));
    }],
    toastcat: [70, 50, (ctx) => { // kat in een boterham
      curve(ctx, '#8d8797', 6, -22, -20, -36, -18, -34, -34);
      [-16, -7, 6, 14].forEach((x) => box(ctx, '#8d8797', x, -10, 6, 10, 3));
      box(ctx, '#c98a45', -23, -37, 42, 31, 8);
      box(ctx, '#ffe2ae', -19.5, -33.5, 35, 24, 6);
      blob(ctx, '#e5344a', -4, -21, 11, 8);
      shape(ctx, '#8d8797', [[8, -36], [11, -48], [18, -39]]);
      shape(ctx, '#8d8797', [[31, -36], [29, -48], [21, -39]]);
      blob(ctx, '#9b95a6', 20, -28, 12.5, 11);
      [15, 25].forEach((x) => eye(ctx, x, -30, 1.7));
      blob(ctx, '#ffb0c0', 20, -26, 2, 1.4);
      smile(ctx, 20, -25.5, 3);
    }],
    piano: [80, 62, (ctx) => {
      shape(ctx, '#23202e', [[-34, -40], [-34, -58], [30, -62], [34, -40]]);
      box(ctx, '#2f2b3d', -36, -40, 72, 13, 3);
      box(ctx, '#ffffff', -32, -36, 62, 7, 0);
      for (let i = 0; i < 12; i += 1) box(ctx, '#111111', -29 + i * 5, -36, 2.4, 4.4, 0);
      [-30, 0, 28].forEach((x) => box(ctx, '#23202e', x - 2, -28, 5, 28, 1));
    }],
    barnrocket: [150, 150, (ctx) => { // boerderij met raketmotor
      [-34, 0, 34].forEach((x) => {
        shape(ctx, '#ff9a2b', [[x - 13, -44], [x + 13, -44], [x, -4]]);
        shape(ctx, '#ffe066', [[x - 7, -44], [x + 7, -44], [x, -20]]);
        box(ctx, '#7c879a', x - 12, -52, 24, 10, 3);
      });
      drawBarn(ctx, -62, -50);
    }],
  };

  // Tekent één figuur uit de lijst op een eigen tekenvlak.
  function paintProp(name) {
    const [width, height, paint] = PROPS[name];
    const { canvas, ctx } = makeCanvas(width + 8, height + 12);
    ctx.translate(width / 2 + 4, height + 4);
    paint(ctx);
    return canvas;
  }

  // ---------- Landschappen ----------

  // Kleurt de lucht.
  function sky(ctx, ...colors) {
    ctx.fillStyle = shade(ctx, 0, 0, 0, HEIGHT * 0.8, ...colors);
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
  }
  // Strooit sterren in de lucht.
  function stars(ctx, rand, count, bottom = 140) {
    for (let i = 0; i < count; i += 1) blob(ctx, `rgba(255, 255, 255, ${0.35 + rand() * 0.6})`, rand() * WIDTH, rand() * bottom, 0.6 + rand());
  }
  // Golvende grond: hoogte, uitwijking, golflengte en kleuren van boven naar onder.
  function land(ctx, top, wave, length, colors, shift = 0) {
    ctx.fillStyle = shade(ctx, 0, top - wave, 0, HEIGHT, ...colors);
    ctx.beginPath();
    ctx.moveTo(0, HEIGHT);
    for (let x = 0; x <= WIDTH + 5; x += 5) ctx.lineTo(x, top - wave * Math.sin(x / length + shift) - wave * 0.4 * Math.sin(x / (length * 0.37)));
    ctx.lineTo(WIDTH + 5, HEIGHT);
    ctx.fill();
  }
  // Strooit stipjes op de grond.
  function speckle(ctx, rand, count, top, ...colors) {
    for (let i = 0; i < count; i += 1) {
      const size = 0.6 + rand() * 2;
      blob(ctx, colors[Math.floor(rand() * colors.length)], rand() * WIDTH, top + rand() * (HEIGHT - top), size * 1.6, size);
    }
  }
  // Tekent een zon of maan met een gloed.
  function sun(ctx, color, glow, x, y, r) {
    const light = ctx.createRadialGradient(x, y, r * 0.7, x, y, r * 3.2);
    light.addColorStop(0, glow);
    light.addColorStop(1, 'rgba(255, 255, 255, 0)');
    blob(ctx, light, x, y, r * 3.2);
    blob(ctx, color, x, y, r);
  }
  // Zet een plant neer.
  function plant(ctx, kind, x, y, size = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size, size);
    PLANTS[kind](ctx, Math.round(x));
    ctx.restore();
  }

  // Dieren en dingen: [naam, x, y, grootte, beweging]; een negatieve grootte
  // draait ze om.
  const PLACES = [
    { // Savanne
      paint(ctx, rand) {
        sky(ctx, '#3b3f86', '#c9566a', '#f79a4b', '#ffd77a');
        sun(ctx, '#fff0b8', 'rgba(255, 220, 130, 0.7)', 620, 150, 40);
        shape(ctx, '#a2607a', [[60, 210], [190, 96], [225, 112], [262, 98], [400, 210]]);
        shape(ctx, '#f6e6ea', [[172, 112], [190, 96], [225, 112], [262, 98], [284, 116], [262, 124], [244, 112], [222, 128], [200, 116], [186, 126]]);
        land(ctx, 204, 6, 90, ['#c98a4a', '#b87a3e']);
        land(ctx, 232, 6, 70, ['#e9bd62', '#b98435', '#7d5524'], 2);
        blob(ctx, '#d9b06a', 392, 296, 92, 19);
        blob(ctx, shade(ctx, 0, 280, 0, 312, '#ffcf8c', '#5f9fbd'), 392, 295, 84, 15);
        for (let i = 0; i < 330; i += 1) {
          const x = rand() * WIDTH;
          const y = 240 + rand() * 88;
          if (Math.abs(x - 392) < 95 && y > 276 && y < 318) continue;
          line(ctx, rand() > 0.5 ? '#8a5f26' : '#f7d98a', 1.3, [[x, y], [x + rand() * 5 - 2.5, y - 7]]);
        }
      },
      things: [['acacia', 105, 250, 1], ['giraffe', 175, 246, 1, 'sway'], ['giraffe', 226, 252, -0.75, 'sway'], ['elephant', 330, 278, 1, 'bob'], ['elephant', 452, 270, -0.6, 'bob'], ['lion', 560, 300, 1, 'bob'], ['acacia', 690, 246, 1.2], ['lion', 742, 262, -0.75, 'bob']],
    },
    { // Moerasjungle
      paint(ctx, rand) {
        sky(ctx, '#0f3a34', '#1f6b52', '#6fb06a', '#cfe39a');
        for (let i = 0; i < 16; i += 1) {
          const x = i * 60 + rand() * 30;
          ctx.fillStyle = `rgba(10, 45, 38, ${0.35 + rand() * 0.3})`;
          ctx.fillRect(x, 0, 12 + rand() * 16, 250);
        }
        for (let i = 0; i < 46; i += 1) blob(ctx, i % 2 ? '#1b5a3d' : '#2b7a4a', i * 20, rand() * 34, 26, 17);
        for (let i = 0; i < 12; i += 1) {
          const x = 30 + i * 76;
          curve(ctx, '#3f8a3a', 3, x, 10, x + 40, 90 + rand() * 60, x + 76, 12);
        }
        land(ctx, 226, 7, 60, ['#3f7d3a', '#1f4a2a']);
        ctx.fillStyle = shade(ctx, 0, 256, 0, HEIGHT, '#5a8a55', '#22483c');
        ctx.fillRect(0, 262, WIDTH, 70);
        for (let i = 0; i < 40; i += 1) { const x = rand() * WIDTH; const y = 268 + rand() * 56; line(ctx, 'rgba(210, 240, 170, 0.35)', 1.3, [[x, y], [x + 26, y]]); }
        for (let i = 0; i < 17; i += 1) {
          const x = rand() * WIDTH;
          const y = 276 + rand() * 46;
          blob(ctx, '#4fa04a', x, y, 13, 4.5);
          if (i % 3 === 0) blob(ctx, '#ff9ecb', x, y - 4, 5, 3.6);
        }
        for (let i = 0; i < 26; i += 1) plant(ctx, ['reed', 'berry', 'poppy', 'mushroom'][i % 4], 15 + i * 33, 254 + rand() * 9, 1.2 + rand() * 0.5);
      },
      things: [['palm', 90, 252, 1.2, 'sway'], ['monkey', 190, 160, 1.2, 'swing'], ['crocodile', 300, 306, 1.2, 'float'], ['frog', 422, 292, 1, 'hop'], ['palm', 470, 250, 1.45, 'sway'], ['parrot', 560, 150, 1.1, 'fly'], ['monkey', 640, 175, 1.35, 'swing'], ['crocodile', 660, 296, -0.9, 'float'], ['palm', 760, 250, 1.1, 'sway'], ['frog', 780, 314, -1.1, 'hop']],
    },
    { // Antarctica
      paint(ctx, rand) {
        sky(ctx, '#0b1b46', '#1f4a86', '#79b4d8', '#e6f4fb');
        stars(ctx, rand, 80, 100);
        [['rgba(110, 255, 190, 0.28)', 60], ['rgba(150, 130, 255, 0.25)', 84], ['rgba(110, 255, 230, 0.22)', 42]].forEach(([color, y], k) => {
          for (let x = 0; x < WIDTH; x += 6) {
            const top = y + Math.sin(x / 70 + k) * 18;
            ctx.fillStyle = shade(ctx, 0, top - 34, 0, top + 24, 'rgba(255, 255, 255, 0)', color, 'rgba(255, 255, 255, 0)');
            ctx.fillRect(x, top - 34, 6, 58);
          }
        });
        [[40, 90], [190, 130], [380, 80], [560, 120], [720, 95]].forEach(([x, h]) => {
          shape(ctx, '#cfe6f6', [[x, 236], [x + 40, 236 - h * 0.7], [x + 70, 236 - h], [x + 110, 236 - h * 0.55], [x + 150, 236]]);
          shape(ctx, '#9cc4e4', [[x + 70, 236 - h], [x + 110, 236 - h * 0.55], [x + 150, 236], [x + 84, 236]]);
        });
        land(ctx, 238, 5, 80, ['#ffffff', '#d6e8f6', '#a9cbe6']);
        ctx.fillStyle = shade(ctx, 0, 268, 0, HEIGHT, '#5aa3d0', '#1d5488');
        ctx.beginPath();
        ctx.ellipse(470, 304, 170, 27, 0, 0, TURN);
        ctx.fill();
        [[370, 300, 26], [560, 312, 32]].forEach(([x, y, r]) => { blob(ctx, '#b7d8ee', x, y + 3, r, 7); blob(ctx, '#ffffff', x, y, r, 6); });
        speckle(ctx, rand, 60, 244, 'rgba(150, 190, 225, 0.4)');
      },
      things: [['igloo', 130, 256, 1.15], ['penguin', 222, 262, 1, 'hop'], ['penguin', 256, 274, 0.8, 'hop'], ['penguin', 290, 262, -0.95, 'hop'], ['whale', 462, 312, 1.15, 'float'], ['penguin', 560, 306, 0.8, 'bob'], ['snowman', 660, 264, 1.2], ['penguin', 712, 270, -1.1, 'hop'], ['penguin', 752, 300, 0.9, 'hop'], ['penguin', 140, 312, 1.1, 'hop']],
    },
    { // Stad
      paint(ctx, rand) {
        sky(ctx, '#141a42', '#46387a', '#c76a86', '#ffc086');
        stars(ctx, rand, 60, 80);
        sun(ctx, '#fdf3d6', 'rgba(255, 246, 214, 0.4)', 730, 50, 20);
        [['#4b4478', 26, 60, 110], ['#2c2d56', 20, 80, 120]].forEach(([color, count, low, high], layer) => {
          for (let i = 0; i < count; i += 1) {
            const w = 30 + rand() * 32;
            const h = low + rand() * high;
            const x = (i / count) * WIDTH + rand() * 12 - 8;
            ctx.fillStyle = color;
            ctx.fillRect(x, 246 - h, w, h);
            if (i % 4 === 0) shape(ctx, color, [[x, 246 - h], [x + w / 2, 226 - h], [x + w, 246 - h]]);
            for (let wy = 254 - h; wy < 236; wy += 11) for (let wx = x + 5; wx < x + w - 6; wx += 9) if (rand() < 0.45 + layer * 0.12) box(ctx, rand() > 0.2 ? '#ffd877' : '#9fd8ff', wx, wy, 4.6, 6, 0.5);
          }
        });
        ctx.fillStyle = '#8d90a5';
        ctx.fillRect(0, 243, WIDTH, 16);
        ctx.fillStyle = shade(ctx, 0, 258, 0, HEIGHT, '#4a4d5f', '#2f3140');
        ctx.fillRect(0, 258, WIDTH, 80);
        [274, 283].forEach((y) => line(ctx, '#9ba3b4', 2, [[0, y], [WIDTH, y]]));
        for (let x = 10; x < WIDTH; x += 52) box(ctx, '#f0e6c8', x, 304, 26, 4, 1);
        for (let x = 60; x < WIDTH - 100; x += 130) {
          line(ctx, '#23253a', 4, [[x, 252], [x, 176]]);
          curve(ctx, '#23253a', 3, x, 178, x + 4, 166, x + 18, 168);
          blob(ctx, 'rgba(255, 225, 140, 0.25)', x + 20, 174, 18);
          blob(ctx, '#ffeaa8', x + 20, 171, 5);
        }
      },
      things: [['atomium', 170, 252, 1.3], ['frituur', 330, 258, 1.05, 'bob'], ['tram', 520, 286, 1.1, 'drive'], ['frituur', 742, 256, 0.85], ['tram', 180, 322, -0.95, 'drive']],
    },
    { // Riool
      paint(ctx, rand) {
        ctx.fillStyle = '#4a4640';
        ctx.fillRect(0, 0, WIDTH, HEIGHT);
        for (let y = 0; y < 250; y += 16) {
          for (let x = -(y % 32); x < WIDTH; x += 34) box(ctx, ['#6a5b4c', '#5e5145', '#75654f', '#59503f'][Math.floor(rand() * 4)], x + 1, y + 1, 32, 14, 2);
        }
        ctx.fillStyle = shade(ctx, 0, 0, 0, 250, 'rgba(10, 14, 12, 0.75)', 'rgba(10, 14, 12, 0.15)', 'rgba(10, 14, 12, 0.5)');
        ctx.fillRect(0, 0, WIDTH, 250);
        [130, 460, 760].forEach((x) => { // buizen waar groen water uit stroomt
          blob(ctx, '#2f3631', x, 160, 42);
          blob(ctx, '#76857c', x, 160, 38);
          blob(ctx, '#161b18', x, 160, 30);
          ctx.fillStyle = shade(ctx, 0, 160, 0, 270, '#c5ee5b', '#6fae35');
          ctx.beginPath();
          ctx.moveTo(x - 25, 176);
          ctx.quadraticCurveTo(x, 164, x + 25, 176);
          ctx.lineTo(x + 28, 270);
          ctx.lineTo(x - 28, 270);
          ctx.fill();
          [-14, 0, 14].forEach((dx) => line(ctx, 'rgba(245, 255, 190, 0.6)', 2, [[x + dx, 182], [x + dx, 262]]));
        });
        line(ctx, '#56655d', 15, [[0, 40], [300, 40], [300, 84], [WIDTH, 84]]);
        line(ctx, '#8fa197', 4, [[0, 36], [304, 36], [304, 80], [WIDTH, 80]]);
        ctx.fillStyle = '#6b6f66';
        ctx.fillRect(0, 240, WIDTH, 26);
        ctx.fillStyle = '#8c9187';
        ctx.fillRect(0, 238, WIDTH, 6);
        ctx.fillStyle = shade(ctx, 0, 262, 0, HEIGHT, '#a8d94a', '#3f6f2a');
        ctx.fillRect(0, 264, WIDTH, 70);
        for (let i = 0; i < 60; i += 1) blob(ctx, i % 3 ? 'rgba(235, 255, 160, 0.45)' : 'rgba(40, 80, 30, 0.4)', rand() * WIDTH, 270 + rand() * 54, 2 + rand() * 9, 1.6 + rand() * 2);
      },
      things: [['rat', 60, 242, 1, 'bob'], ['eyes', 130, 172, 1.2, 'blink'], ['duck', 230, 304, 1.2, 'float'], ['toilet', 330, 242, 1.2], ['rat', 390, 242, -1.1, 'bob'], ['eyes', 460, 172, 1, 'blink'], ['crocodile', 545, 308, 1.2, 'float'], ['duck', 552, 290, 0.8, 'float'], ['rat', 640, 242, 1.4, 'bob'], ['eyes', 760, 172, 1.3, 'blink'], ['duck', 720, 316, -1, 'float']],
    },
    { // Titanic
      paint(ctx, rand) {
        sky(ctx, '#2a86b0', '#12587f', '#0a3558', '#06203c');
        for (let i = 0; i < 8; i += 1) shape(ctx, 'rgba(190, 240, 255, 0.07)', [[i * 120, 0], [i * 120 + 44, 0], [i * 120 - 60, 260], [i * 120 - 150, 260]]);
        land(ctx, 246, 7, 70, ['#4d6f7c', '#1d3a50']);
        ctx.save(); // het wrak
        ctx.translate(400, 236);
        ctx.rotate(-0.07);
        shape(ctx, shade(ctx, 0, -70, 0, 40, '#3a2c33', '#1c1a26'), [[-240, -62], [232, -62], [204, 40], [-190, 40]]);
        shape(ctx, '#7b3a30', [[-205, 14], [213, 14], [204, 40], [-190, 40]]);
        line(ctx, '#d8b45a', 2.4, [[-238, -56], [230, -56]]);
        box(ctx, '#d9d2c0', -150, -88, 300, 27, 2);
        box(ctx, '#bdb5a2', -120, -106, 235, 19, 2);
        for (let x = -140; x < 144; x += 18) box(ctx, rand() > 0.35 ? '#ffd877' : '#2c3b4a', x, -80, 9, 9, 4);
        for (let x = -205; x < 212; x += 24) { blob(ctx, '#c9a24c', x, -36, 5.5); blob(ctx, rand() > 0.4 ? '#ffd877' : '#14222f', x, -36, 3.6); }
        [-95, -30, 35, 100].forEach((x, i) => {
          const h = i === 3 ? 28 : 56;
          shape(ctx, '#c98a3c', [[x - 14, -106], [x + 14, -106], [x + 9, -106 - h], [x - 19, -106 - h]]);
          if (i < 3) shape(ctx, '#1d1a22', [[x - 17, -150], [x + 10, -150], [x + 9, -162], [x - 19, -162]]);
        });
        text(ctx, 'TITANIC', -150, -14, 17, '#e8d49a');
        shape(ctx, '#071827', [[70, 40], [84, 2], [98, 14], [112, -8], [128, 12], [140, 40]]);
        for (let i = 0; i < 14; i += 1) curve(ctx, '#3f7d5a', 3, -210 + i * 31, -62, -214 + i * 31, -48, -207 + i * 31, -40 + rand() * 16);
        ctx.restore();
        land(ctx, 270, 6, 50, ['#c9b98a', '#6d7a72', '#2c4a5a'], 1);
        for (let i = 0; i < 26; i += 1) {
          const x = 14 + i * 35;
          const h = 22 + rand() * 40;
          [-5, 0, 6].forEach((dx) => curve(ctx, ['#3f9a5f', '#d95b7a', '#2f7d6a'][i % 3], 4, x + dx, 322, x + dx * 2 + 9, 322 - h * 0.5, x + dx * 2 - 3, 322 - h));
        }
        for (let i = 0; i < 46; i += 1) { ctx.strokeStyle = 'rgba(220, 245, 255, 0.5)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(rand() * WIDTH, rand() * 250, 1.5 + rand() * 4, 0, TURN); ctx.stroke(); }
      },
      things: [['fish', 90, 110, 1.2, 'swim'], ['octopus', 130, 292, 1.1, 'bob'], ['bluefish', 240, 70, 1.1, 'swim'], ['piano', 330, 306, 1, 'sway'], ['divecow', 452, 312, 1, 'bob'], ['angler', 640, 90, 1.2, 'swim'], ['chest', 610, 308, 1.1], ['fish', 520, 60, -1, 'swim'], ['fish', 720, 190, 0.8, 'swim'], ['bluefish', 770, 130, -1, 'swim']],
    },
    { // Mars
      paint(ctx, rand) {
        sky(ctx, '#1f1026', '#5a2433', '#c25a3c', '#f2a268');
        stars(ctx, rand, 90, 120);
        blob(ctx, '#3f8fe0', 150, 56, 13);
        blob(ctx, '#5fbf6a', 146, 52, 6, 4);
        blob(ctx, '#d9c3b0', 700, 70, 18, 14);
        blob(ctx, '#d9c3b0', 755, 44, 8, 6);
        shape(ctx, '#8f3c2c', [[330, 226], [430, 110], [478, 100], [520, 112], [640, 226]]);
        shape(ctx, '#6f2c24', [[478, 100], [520, 112], [640, 226], [540, 226]]);
        land(ctx, 218, 9, 85, ['#b5523a', '#8a3a2a']);
        land(ctx, 240, 6, 60, ['#dd7a4a', '#a8482f', '#6b2a22'], 2);
        [[120, 300, 46], [350, 312, 34], [560, 290, 40], [740, 312, 44]].forEach(([x, y, r]) => { blob(ctx, '#e89464', x, y - 2, r, r * 0.27); blob(ctx, '#7d3226', x, y, r * 0.86, r * 0.2); });
        speckle(ctx, rand, 130, 250, '#8a3a2a', '#f0a070', '#5e251d');
        ctx.fillStyle = 'rgba(200, 235, 255, 0.28)'; // serre met planten
        ctx.beginPath();
        ctx.arc(230, 254, 52, Math.PI, TURN);
        ctx.fill();
        [190, 208, 226, 244, 262].forEach((x, i) => plant(ctx, ['corn', 'lettuce', 'sunflower', 'tomato', 'cabbage'][i], x, 252, 1.3));
        ctx.strokeStyle = 'rgba(240, 250, 255, 0.8)';
        ctx.lineWidth = 2;
        [52, 26].forEach((rx) => { ctx.beginPath(); ctx.ellipse(230, 254, rx, 52, 0, Math.PI, TURN); ctx.stroke(); });
      },
      things: [['alien', 90, 262, 1, 'bob'], ['rover', 345, 292, 1.15, 'drive'], ['ufo', 450, 90, 1.2, 'fly'], ['frituur', 500, 262, 1.1], ['alien', 565, 272, 1, 'hop'], ['alien', 598, 276, -0.8, 'hop'], ['alien', 632, 272, 1.1, 'hop'], ['spacecow', 735, 276, 0.95, 'float']],
    },
    { // Snoepland
      paint(ctx, rand) {
        sky(ctx, '#8f7be8', '#e59be0', '#ffc9dd', '#fff0c9');
        [['#ff7a7a', 150], ['#ffb84d', 141], ['#fff06a', 132], ['#7fe08a', 123], ['#6cc6f0', 114], ['#b28cf0', 105]].forEach(([color, r]) => { ctx.strokeStyle = color; ctx.lineWidth = 9.5; ctx.beginPath(); ctx.arc(450, 236, r + 40, Math.PI, TURN); ctx.stroke(); });
        [[110, 60], [330, 40], [640, 58], [800, 84]].forEach(([x, y]) => [[-24, 4, 18], [0, -4, 24], [24, 4, 18]].forEach(([dx, dy, r]) => blob(ctx, '#ffe3f2', x + dx, y + dy, r, r * 0.7)));
        [[210, '#f6d7b0', '#ff9ecb'], [610, '#f6d7b0', '#8a5230']].forEach(([x, cone, ice]) => {
          shape(ctx, cone, [[x - 60, 250], [x + 60, 250], [x + 34, 170], [x - 34, 170]]);
          [[0, 160, 50], [-6, 124, 38], [3, 96, 25]].forEach(([dx, y, r]) => blob(ctx, ice, x + dx, y, r, r * 0.76));
          blob(ctx, '#e5344a', x + 3, 74, 9);
        });
        land(ctx, 238, 7, 70, ['#ffb3d4', '#ff8fbd', '#d9669a']);
        shape(ctx, '#6b3d20', [[330, HEIGHT], [370, 268], [420, 250], [470, 262], [520, HEIGHT]]);
        for (let i = 0; i < 9; i += 1) line(ctx, '#a0653a', 3, [[372 + rand() * 80, 274 + i * 6], [392 + rand() * 90, 276 + i * 6]]);
        for (let i = 0; i < 150; i += 1) box(ctx, ['#ffffff', '#ffd23f', '#6cc6f0', '#7fe08a', '#e5344a'][i % 5], rand() * WIDTH, 254 + rand() * 72, 7, 2.6, 1.3);
      },
      things: [['lollipop', 60, 256, 1.1, 'sway'], ['cookiehouse', 160, 264, 1.1], ['gummy', 250, 288, 1, 'hop'], ['cane', 312, 266, 1.2], ['duck', 440, 304, 1, 'float'], ['cupcake', 560, 290, 1.1, 'bob'], ['lollipop', 630, 258, 0.9, 'sway'], ['gummy', 690, 300, -1.2, 'hop'], ['cane', 740, 262, -1.1], ['cow', 340, 312, -0.8, 'bob'], ['lollipop', 790, 266, 0.8, 'sway']],
    },
    { // Dinodisco
      paint(ctx, rand) {
        sky(ctx, '#160a33', '#3b1466', '#8a1f7d', '#e0486a');
        stars(ctx, rand, 80, 110);
        shape(ctx, '#3a1d33', [[250, 236], [352, 108], [400, 108], [520, 236]]);
        shape(ctx, '#ff6a2b', [[352, 108], [400, 108], [404, 150], [390, 134], [380, 176], [368, 132], [356, 146]]);
        [[376, 82, 16], [396, 58, 20], [370, 34, 24]].forEach(([x, y, r]) => blob(ctx, 'rgba(255, 170, 190, 0.35)', x, y, r));
        [[130, '#ff4fa0'], [450, '#7fe0ff'], [700, '#ffe066'], [300, '#8df0a0'], [580, '#b28cff']].forEach(([x, color], i) => {
          ctx.globalAlpha = 0.2;
          shape(ctx, color, [[x, 0], [x + 12, 0], [x + 130 - i * 34, 250], [x + 10 - i * 44, 250]]);
          ctx.globalAlpha = 1;
        });
        ctx.fillStyle = '#1d1230';
        ctx.fillRect(0, 238, WIDTH, 100);
        const colors = ['#ff4fa0', '#ffd23f', '#38c8f0', '#7be070', '#a46cf5', '#ff8a3a'];
        for (let row = 0; row < 5; row += 1) {
          const y = 242 + row * 17;
          for (let i = -9; i < 10; i += 1) {
            // Plaats van een tegel op de dansvloer.
            const at = (n, d) => 450 + n * (54 + (row + d) * 11);
            shape(ctx, colors[Math.floor(rand() * 6)], [[at(i, 0) + 1, y], [at(i + 1, 0) - 1, y], [at(i + 1, 1) - 1, y + 15], [at(i, 1) + 1, y + 15]]);
          }
        }
      },
      things: [['speaker', 50, 254, 1.3, 'beat'], ['trex', 128, 278, 1.1, 'dance'], ['disco', 280, 92, 1.1, 'swing'], ['bronto', 262, 292, 1.05, 'dance'], ['cow', 470, 312, 1, 'dance'], ['trex', 560, 280, -0.8, 'dance'], ['disco', 610, 96, 1.2, 'swing'], ['penguin', 640, 312, 1.1, 'dance'], ['bronto', 712, 274, -0.8, 'dance'], ['speaker', 794, 256, 1.2, 'beat']],
    },
    { // Koeienplaneet
      paint(ctx, rand) {
        sky(ctx, '#07061c', '#1a1140', '#3a1f66', '#6a3b8a');
        stars(ctx, rand, 230, 300);
        for (let i = 0; i < 130; i += 1) { const x = rand() * WIDTH; blob(ctx, 'rgba(255, 255, 255, 0.09)', x, 150 - x * 0.12 + (rand() - 0.5) * 60, 20 + rand() * 24, 8 + rand() * 12); }
        blob(ctx, '#ffd95c', 700, 70, 42); // maan van kaas
        [[684, 56, 9], [716, 76, 11], [694, 92, 6], [722, 48, 5]].forEach(([x, y, r]) => blob(ctx, '#d9a530', x, y, r));
        blob(ctx, '#f7f1e8', 260, 80, 38); // planeet met koeienvlekken en ring
        [[244, 66, 12, 9], [276, 86, 13, 10], [254, 100, 8, 6]].forEach((spot) => blob(ctx, '#3b2c2a', ...spot));
        ctx.strokeStyle = '#f0a9a6';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.ellipse(260, 82, 62, 13, -0.2, -0.25, Math.PI + 0.25);
        ctx.stroke();
        land(ctx, 240, 8, 80, ['#fffdf8', '#e6ddd0', '#a89f96']);
        for (let i = 0; i < 26; i += 1) blob(ctx, '#3b2c2a', rand() * WIDTH, 262 + rand() * 60, 12 + rand() * 22, 5 + rand() * 7);
        blob(ctx, '#f7f9ff', 470, 306, 88, 14);
        blob(ctx, '#ffffff', 460, 303, 70, 9);
      },
      things: [['spacecow', 90, 262, 1.1, 'hop'], ['milk', 175, 262, 1.1, 'sway'], ['ufo', 380, 70, 1.4, 'fly'], ['cow', 384, 172, 0.8, 'fly'], ['spacecow', 300, 296, -1, 'hop'], ['duck', 470, 304, 1.1, 'float'], ['barnrocket', 580, 236, 0.95, 'fly'], ['spacecow', 690, 306, 1.2, 'hop'], ['spacecow', 520, 60, 0.6, 'spin'], ['cheese', 770, 268, 1.1, 'bob']],
    },
    { // Ondersteboven
      paint(ctx) {
        ctx.save();
        ctx.translate(0, HEIGHT);
        ctx.scale(1, -1);
        [drawBackground(WIDTH), drawField(WIDTH, true)].forEach((layer) => ctx.drawImage(layer, 0, 0, WIDTH, HEIGHT));
        ctx.restore();
        [[90, 262, 60], [240, 292, 90], [420, 268, 76], [600, 296, 92], [770, 272, 70], [860, 268, 60]].forEach(([x, y, r]) => [[-0.6, 6, 0.55], [0, 0, 0.7], [0.6, 6, 0.55]].forEach(([dx, dy, part]) => blob(ctx, 'rgba(255, 255, 255, 0.85)', x + dx * r, y + dy, r * part, r * part * 0.42)));
      },
      things: [['cow', 130, 140, 1, 'flip'], ['cow', 330, 134, -1, 'flip'], ['penguin', 420, 262, 1.2, 'hop'], ['fish', 250, 246, 1.3, 'swim'], ['cow', 700, 136, 1, 'flip'], ['whale', 610, 280, 1.2, 'float'], ['toilet', 500, 160, 1, 'flip'], ['toastcat', 765, 262, 1, 'bob']],
    },
    { // In de koelkast
      paint(ctx, rand) {
        sky(ctx, '#f7fbff', '#dcebf7', '#b9d3e8');
        for (let x = 0; x < WIDTH; x += 150) line(ctx, 'rgba(140, 175, 205, 0.35)', 3, [[x, 0], [x, HEIGHT]]);
        sun(ctx, '#fffbe0', 'rgba(255, 250, 200, 0.9)', 450, 16, 26);
        ctx.fillStyle = 'rgba(150, 195, 225, 0.7)';
        ctx.fillRect(0, 118, 800, 9);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
        ctx.fillRect(0, 116, 800, 3);
        ctx.fillStyle = shade(ctx, 0, 240, 0, HEIGHT, '#cfe4f4', '#86aeca');
        ctx.fillRect(0, 244, WIDTH, 90);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 242, WIDTH, 4);
        for (let i = 0; i < 90; i += 1) blob(ctx, 'rgba(255, 255, 255, 0.75)', rand() * WIDTH, rand() * 326, 1 + rand() * 2.4);
        for (let i = 0; i < 40; i += 1) shape(ctx, 'rgba(235, 248, 255, 0.95)', [[i * 23, 0], [i * 23 + 13, 0], [i * 23 + 6, 10 + rand() * 24]]);
      },
      things: [['milk', 80, 262, 1.25, 'bob'], ['egg', 60, 120, 1.1, 'bob'], ['egg', 108, 120, 1.1, 'bob'], ['egg', 156, 120, 1.1, 'hop'], ['broccoli', 190, 266, 1.3, 'sway'], ['cheese', 290, 282, 1.3, 'bob'], ['jam', 270, 120, 1.2], ['penguin', 390, 270, 1.1, 'hop'], ['cupcake', 380, 119, 1.1], ['toastcat', 500, 290, 1.2, 'bob'], ['jam', 600, 268, 1.35], ['snowman', 540, 120, 1.1, 'bob'], ['broccoli', 700, 272, -1.1, 'dance'], ['egg', 680, 120, 1.2, 'hop'], ['milk', 770, 274, 0.9, 'bob']],
    },
    { // Zwart gat
      paint(ctx, rand) {
        sky(ctx, '#020108', '#0b0524', '#1c0a3c', '#2f1052');
        stars(ctx, rand, 260, HEIGHT);
        for (let i = 26; i > 0; i -= 1) {
          ctx.strokeStyle = `hsla(${18 + i * 11}, 95%, ${68 - i}%, ${0.75 - i * 0.022})`;
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.ellipse(430, 140, 66 + i * 9, 20 + i * 4.6, -0.22, i * 0.4, i * 0.4 + 5.2);
          ctx.stroke();
        }
        blob(ctx, '#000000', 430, 138, 62);
        ctx.strokeStyle = '#ffe9b8';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(430, 138, 63, 0, TURN);
        ctx.stroke();
        for (let i = 0; i < 9; i += 1) curve(ctx, i % 2 ? '#ffe08a' : '#f7c65a', 3, 250 + i * 6, HEIGHT, 330 + i * 30, 250 - i * 9, 420 + i * 4, 176); // spaghetti
        [[250, 300, 13], [292, 316, 12], [326, 306, 11]].forEach(([x, y, r]) => { blob(ctx, '#8a4a2a', x, y, r); blob(ctx, '#c9402f', x, y - 5, r * 0.8, r * 0.45); });
      },
      things: [['clock', 90, 130, 1.1, 'spin'], ['sock', 170, 240, 1.1, 'spin'], ['bath', 120, 300, 1.1, 'float'], ['toastcat', 270, 90, 1, 'spin'], ['piano', 590, 280, 1, 'float'], ['spacecow', 660, 120, 0.9, 'spin'], ['toilet', 560, 80, 0.9, 'spin'], ['clock', 750, 200, 1.2, 'float'], ['duck', 480, 300, 1.4, 'float'], ['frituur', 740, 310, 0.9, 'float'], ['trex', 385, 306, 0.75, 'spin']],
    },
  ];

  // Na de laatste plaats: alles door elkaar, bij elk doel weer anders.
  function chaos(index) {
    const names = Object.keys(PROPS);
    const pick = random(index * 7919);
    for (let i = 0; i < 5; i += 1) pick();
    const base = PLACES[Math.floor(pick() * PLACES.length)];
    const moves = ['spin', 'dance', 'hop', 'fly', 'float', 'swing', 'bob'];
    return {
      hue: 40 + Math.floor(pick() * 280),
      paint: base.paint,
      things: Array.from({ length: 16 }, (_, i) => {
        const size = (0.5 + pick() ** 2 * 1.1) * (pick() > 0.5 ? 1 : -1);
        return [names[Math.floor(pick() * names.length)], 40 + i * 48 + pick() * 24, i % 2 ? 90 + pick() * 90 : 262 + pick() * 54, size, moves[Math.floor(pick() * moves.length)]];
      }),
    };
  }

  // Tekent het landingsplatform.
  function drawPad(ctx) {
    const { x, y } = PAD;
    [-22, 22].forEach((dx) => line(ctx, '#4d5566', 5, [[x + dx * 0.8, y + 6], [x + dx, y + 44]]));
    line(ctx, '#4d5566', 2.4, [[x - 18, y + 10], [x + 21, y + 40]]);
    line(ctx, '#4d5566', 2.4, [[x + 18, y + 10], [x - 21, y + 40]]);
    box(ctx, '#9aa4b5', x - 33, y - 2, 66, 11, 3);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x - 31, y + 3, 62, 5);
    ctx.clip();
    for (let i = -4; i < 6; i += 1) shape(ctx, i % 2 ? '#22252f' : '#ffd23f', [[x + i * 9, y + 8], [x + i * 9 + 9, y + 8], [x + i * 9 + 14, y + 3], [x + i * 9 + 5, y + 3]]);
    ctx.restore();
  }

  // Maakt een figuur die beweegt (dansen, zweven, zwemmen...).
  function buildThing([name, x, y, size, move], index) {
    const thing = document.createElement('div');
    thing.className = `donation-thing${move ? ` is-${move}` : ''}`;
    thing.style.left = `${x}px`;
    thing.style.top = `${y}px`;
    thing.style.setProperty('--wait', `${-((index * 1.7) % 6)}s`);
    const canvas = paintProp(name);
    const [width, height] = PROPS[name];
    canvas.style.left = `${-(width / 2 + 4)}px`;
    canvas.style.top = `${-(height + 4)}px`;
    const inner = document.createElement('div');
    inner.style.transform = `scale(${size}, ${Math.abs(size)})`;
    inner.append(canvas);
    thing.append(inner);
    canvas.addEventListener('click', () => {
      if (name.includes('cow')) window.astrorafSound.moo();
      else window.astrorafSound.pop(PROPS[name][1]);
      inner.classList.remove('is-poked');
      void inner.offsetWidth; // animatie opnieuw laten starten
      inner.classList.add('is-poked');
    });
    return thing;
  }

  // Tekent plaats `index` (1 = de eerste na de boerderij) in `holder`.
  function drawPlace(index, holder) {
    const place = PLACES[index - 1] || chaos(index);
    const { canvas, ctx } = makeCanvas(WIDTH, HEIGHT);
    if (place.hue) canvas.style.filter = `hue-rotate(${place.hue}deg)`;
    place.paint(ctx, random(index * 97 + 5));
    const front = makeCanvas(100, 60);
    front.ctx.translate(50 - PAD.x, 8 - PAD.y);
    drawPad(front.ctx);
    front.canvas.style.left = `${PAD.x - 50}px`;
    front.canvas.style.top = `${PAD.y - 8}px`;
    holder.replaceChildren(canvas, ...place.things.map(buildThing), front.canvas);
  }

  window.astrorafWorld = { WIDTH, COUNT: PLACES.length, drawPlace, paintProp, propNames: Object.keys(PROPS) };
})();

// Het landschap en het geluid bij de donaties (zie donation.js). Alles wordt
// hier in blokjes ("pixels") getekend, zodat het op elke breedte past.
(() => {
  const PIXEL = 3; // één getekende pixel is 3 schermpixels
  const HEIGHT = 112;
  const GROUND = 78; // hoogte (van boven) waarop de raket staat
  const EDGE = 14; // midden van de eerste en de laatste heuvel

  const SOIL = { line: '#2b1a10', dark: '#4b2f1c', mid: '#603f26', light: '#785033', rim: '#96693f' };
  const GREEN = { line: '#1c3514', dark: '#33611f', mid: '#437c2a', light: '#5a9a38', rim: '#86c552' };
  const COLORS = {
    k: '#2b1d1a', w: '#f4efe6', b: '#3b2c2a', p: '#e79a9a', g: '#3f8a2b', l: '#8fd14f', o: '#ee8a2b',
    y: '#f7cf45', n: '#7a4b22', v: '#8d6bc4', q: '#c3a4ea', r: '#c8402f', e: '#e8604a',
  };
  const CROPS = [
    ['.l.l.', '..l..', '.ooo.', '.ooo.', '..o..'], // wortels
    ['.yyy.', 'yynyy', '.yyy.', '..g..', '.lg..'], // zonnebloemen
    ['.....', '.qlq.', 'qvlvq', 'vlvlv', '.vvv.'], // rode kolen
    ['..g..', '.eee.', 'rerrr', 'rrrrr', '.rrr.'], // tomaten
    ['.....', '.lgl.', 'lglgl', 'glllg', '.ggg.'], // sla
  ];
  const COW_UP = [
    '..............k.k.',
    '.............kwwwk',
    '.kkkkkkkkkkkkkwkwk',
    'kwwbbbwwwwbbwwwwpp',
    'kwbbbbbwwbbbbwwkpp',
    'kwwbbbwwwwbbwwk...',
    'k.wwwwwwwwwwwk....',
    '..wwwwppwwwwwk....',
    '..kwk.pp.kwk......',
    '..kwk....kwk......',
    '..kkk....kkk......',
  ];
  const COW_DOWN = [
    '..................',
    '..................',
    '.kkkkkkkkkkkkk....',
    'kwwbbbwwwwbbwwk...',
    'kwbbbbbwwbbbbwwk..',
    'kwwbbbwwwwbbwwwk.k',
    'k.wwwwwwwwwwwkwwwk',
    '..wwwwppwwwwwkwkwk',
    '..kwk.pp.kwk.kwwpp',
    '..kwk....kwk..kkpp',
    '..kkk....kkk......',
  ];
  const CHUTE = [
    '......kkkkkkkk......',
    '...kkkeewweewwkkk...',
    '..keeewwweewwweeek..',
    '.keeewwwweewwwweeek.',
    'keeeewwwweewwwweeeek',
    'keeewwwwweewwwwweeek',
    'kkkkkkkkkkkkkkkkkkkk',
    '.k......k..k......k.',
    '..k.....k..k.....k..',
    '...k....k..k....k...',
    '....k...k..k...k....',
    '.....k...kk...k.....',
    '......k..kk..k......',
    '.......k.kk.k.......',
    '........kkkk........',
  ];

  // Altijd dezelfde "willekeur", zodat de akker bij elke tekening gelijk blijft.
  function random(seed) {
    let state = seed;
    return () => {
      state = (state * 1664525 + 1013904223) % 4294967296;
      return state / 4294967296;
    };
  }

  function makeCanvas(width, height) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    canvas.style.width = `${width * PIXEL}px`;
    canvas.style.height = `${height * PIXEL}px`;
    return canvas;
  }

  function dot(ctx, color, x, y, width = 1, height = 1) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), width, height);
  }

  function drawMap(ctx, map, x, y) {
    map.forEach((row, dy) => [...row].forEach((char, dx) => {
      if (char !== '.') dot(ctx, COLORS[char], x + dx, y + dy);
    }));
  }

  function spriteCanvas(map) {
    const canvas = makeCanvas(map[0].length, map.length);
    drawMap(canvas.getContext('2d'), map, 0, 0);
    return canvas;
  }

  // ---------- Lucht, wei en boerderij ----------

  function drawBarn(ctx, x, base) {
    // Silo
    dot(ctx, '#2b1d1a', x + 31, base - 31, 11, 31);
    dot(ctx, '#b9c1cc', x + 32, base - 29, 9, 29);
    dot(ctx, '#dfe5ec', x + 33, base - 29, 2, 29);
    dot(ctx, '#8b95a5', x + 39, base - 29, 2, 29);
    dot(ctx, '#c8402f', x + 33, base - 33, 7, 3);
    dot(ctx, '#c8402f', x + 32, base - 31, 9, 2);
    for (let y = base - 24; y < base; y += 7) dot(ctx, '#8b95a5', x + 32, y, 9, 1);
    // Schuur
    dot(ctx, '#2b1d1a', x, base - 19, 32, 19);
    dot(ctx, '#a93226', x + 1, base - 19, 30, 19);
    for (let i = 3; i < 30; i += 4) dot(ctx, '#8c261c', x + i, base - 19, 1, 19);
    // Dak
    for (let i = 0; i < 12; i += 1) {
      const inset = i < 7 ? 15 - Math.round(i * 1.5) : 5 - i + 6;
      dot(ctx, '#2b1d1a', x - 2 + inset, base - 31 + i, 36 - inset * 2, 1);
      dot(ctx, i % 3 ? '#6b4a3a' : '#825c48', x - 1 + inset, base - 31 + i, Math.max(0, 34 - inset * 2), 1);
    }
    // Zolderluik, poort en verlicht raam
    dot(ctx, '#f4efe6', x + 13, base - 26, 6, 6);
    dot(ctx, '#ffd76a', x + 14, base - 25, 4, 4);
    dot(ctx, '#f4efe6', x + 10, base - 13, 12, 13);
    dot(ctx, '#7d2118', x + 11, base - 12, 10, 12);
    for (let i = 0; i < 10; i += 1) {
      dot(ctx, '#f4efe6', x + 11 + i, base - 12 + i, 1, 2);
      dot(ctx, '#f4efe6', x + 20 - i, base - 12 + i, 1, 2);
    }
    [3, 24].forEach((left) => {
      dot(ctx, '#f4efe6', x + left, base - 14, 5, 6);
      dot(ctx, '#ffd76a', x + left + 1, base - 13, 3, 4);
    });
  }

  function drawTree(ctx, x, base) {
    dot(ctx, '#4b2f1c', x + 5, base - 7, 3, 7);
    [[2, -17, 9, 3], [0, -14, 13, 5], [1, -9, 11, 3]].forEach(([dx, dy, w, h]) => dot(ctx, '#1f4d2a', x + dx, base + dy, w, h));
    [[3, -16, 5, 2], [1, -13, 6, 3], [8, -11, 3, 2]].forEach(([dx, dy, w, h]) => dot(ctx, '#33703a', x + dx, base + dy, w, h));
  }

  const meadowTop = (x) => Math.round(68 - 4 * Math.sin(x / 34) - 2 * Math.sin(x / 13 + 1));

  function drawBackground(width) {
    const canvas = makeCanvas(width, HEIGHT);
    const ctx = canvas.getContext('2d');
    const rand = random(7);
    const sky = ['#1b2a5c', '#24387a', '#31509a', '#4a70b8', '#7196cc', '#a9b4c9', '#e2bd96', '#f2c58a'];
    for (let y = 0; y < HEIGHT; y += 1) {
      const level = Math.min(sky.length - 1, (y / 72) * sky.length);
      dot(ctx, sky[Math.floor(level)], 0, y, width);
      // Gestippelde overgang naar de volgende kleur
      if (level % 1 > 0.6 && level < sky.length - 1) {
        for (let x = y % 2; x < width; x += 2) dot(ctx, sky[Math.floor(level) + 1], x, y);
      }
    }
    for (let i = 0; i < width / 9; i += 1) dot(ctx, i % 3 ? '#a9c4ff' : '#ffffff', rand() * width, rand() * 26);

    const moonX = Math.round(width * 0.86);
    for (let y = -7; y <= 7; y += 1) {
      for (let x = -7; x <= 7; x += 1) {
        if (x * x + y * y <= 50) dot(ctx, x + y > 5 ? '#d9cda6' : '#fdf3d6', moonX + x, 13 + y);
      }
    }
    [[-3, -2, 3, 2], [2, 2, 2, 2], [-2, 3, 2, 1]].forEach(([x, y, w, h]) => dot(ctx, '#d9cda6', moonX + x, 13 + y, w, h));

    for (let x = 0; x < width; x += 1) {
      const far = Math.round(60 - 5 * Math.sin(x / 27 + 2) - 2 * Math.sin(x / 9));
      dot(ctx, '#3d5f7a', x, far, 1, HEIGHT);
      dot(ctx, '#52789a', x, far);
    }
    for (let x = 0; x < width; x += 1) {
      dot(ctx, '#4f8f45', x, meadowTop(x), 1, HEIGHT);
      dot(ctx, '#7dbb5b', x, meadowTop(x));
      for (let i = 0; i < 2; i += 1) dot(ctx, rand() > 0.5 ? '#437c3c' : '#66a553', x, meadowTop(x) + 2 + rand() * 24);
    }

    const barnX = Math.round(width * 0.6) - 16;
    drawTree(ctx, barnX - 17, meadowTop(barnX - 10) + 2);
    if (width > 160) drawTree(ctx, barnX + 46, meadowTop(barnX + 50) + 2);
    drawBarn(ctx, barnX, meadowTop(barnX + 16) + 5);
    for (let x = 0; x < width; x += 1) { // omheining
      if (x > barnX - 3 && x < barnX + 44) continue;
      dot(ctx, '#d8c3a0', x, meadowTop(x) + 4);
      dot(ctx, '#d8c3a0', x, meadowTop(x) + 7);
      if (x % 9 === 0) dot(ctx, '#f0e0c2', x, meadowTop(x) + 2, 1, 7);
    }
    return canvas;
  }

  // ---------- De akker: overlappende heuveltjes met voren ----------

  function drawField(width, grown) {
    const canvas = makeCanvas(width, HEIGHT);
    const ctx = canvas.getContext('2d');
    const rand = random(21);
    const colors = grown ? GREEN : SOIL;
    const count = Math.max(2, Math.round((width - EDGE * 2) / 44));
    const gap = (width - EDGE * 2) / count;
    const hills = [];
    for (let i = 0; i <= count; i += 1) {
      const isEnd = i === 0 || i === count;
      hills.push({ x: EDGE + i * gap, top: GROUND + (isEnd ? 0 : (i % 2) * 4 - 1), half: gap * 0.78, kind: i });
    }
    for (let i = -1; i <= count; i += 1) {
      hills.push({ x: EDGE + (i + 0.5) * gap, top: 91 + (((i + 2) % 3) - 1) * 2, half: gap * 0.74, kind: i + 3 });
    }

    hills.forEach(({ x: center, top, half, kind }) => {
      const depth = 42;
      for (let x = Math.ceil(center - half); x <= center + half; x += 1) {
        const side = (x - center) / half;
        const edge = Math.round(top + depth * (1 - Math.sqrt(1 - Math.min(1, side * side))));
        for (let y = edge; y < HEIGHT; y += 1) {
          const down = y - edge;
          // Voren die vanaf de top uitwaaieren, met een beetje ruwe randen
          const furrow = ((x - center) / (1 + (y - top) / 34) + 200 + (rand() - 0.5) * 0.7) % 7;
          let color = furrow < 2.4 ? colors.dark : furrow < 5 ? colors.mid : colors.light;
          if (rand() < 0.07) color = rand() < 0.5 ? colors.dark : colors.light;
          if (side > 0.62 && rand() < 0.6) color = colors.dark;
          if (down === 0) color = colors.line;
          else if (down <= 2 && side < 0.35 && rand() < 0.85) color = colors.rim;
          dot(ctx, color, x, y);
        }
      }
      // Gewassen op de groene akker, steentjes en kluiten op de bruine
      const crop = CROPS[((kind % CROPS.length) + CROPS.length) % CROPS.length];
      for (let row = 0; row < 4; row += 1) {
        for (let x = center - half * 0.72 + (row % 2) * 4; x < center + half * 0.72; x += 8) {
          const side = (x - center) / half;
          const y = top + depth * (1 - Math.sqrt(1 - side * side)) + 1 + row * 8;
          const shift = Math.round((rand() - 0.5) * 2);
          if (grown) {
            dot(ctx, colors.line, x - 2 + shift, y + 5, 5);
            drawMap(ctx, crop, Math.round(x) - 2 + shift, Math.round(y));
          } else if (rand() < 0.4) {
            dot(ctx, colors.line, x + shift, y + 3, 3, 2);
            dot(ctx, rand() < 0.5 ? '#a89a8a' : colors.rim, x + shift, y + 2, 2, 2);
          }
        }
      }
    });
    return canvas;
  }

  function buildCow(part, width, flipped) {
    const cow = document.createElement('div');
    cow.className = `donation-cow${flipped ? ' is-flipped' : ''}`;
    cow.append(spriteCanvas(COW_UP), spriteCanvas(COW_DOWN));
    const x = Math.round(width * part);
    cow.style.left = `${x * PIXEL}px`;
    cow.style.top = `${(meadowTop(x + 9) - 5) * PIXEL}px`;
    cow.style.setProperty('--wait', `${-part * 9}s`);
    cow.addEventListener('click', () => sound.moo());
    return cow;
  }

  // Tekent alles op maat van `scene` en geeft terug hoe hoog de grond ligt.
  function drawLandscape(scene, bareLayer, grownLayer) {
    const width = Math.ceil(scene.clientWidth / PIXEL);
    const cows = width > 200 ? [[0.17, false], [0.33, true], [0.44, false], [0.79, true]] : [[0.2, false], [0.8, true]];
    bareLayer.replaceChildren(
      drawBackground(width),
      ...cows.map(([part, flipped]) => buildCow(part, width, flipped)),
      drawField(width, false),
    );
    grownLayer.replaceChildren(drawField(width, true));
    return { ground: scene.clientHeight - GROUND * PIXEL };
  }

  // ---------- Geluid, volledig door de browser zelf gemaakt ----------

  const MUTE_KEY = 'astroraf-donation-muted';
  let audio = null;
  let muted = localStorage.getItem(MUTE_KEY) === '1';

  // Een browser laat geluid pas toe nadat de bezoeker iets aangeklikt heeft.
  function ready() {
    if (muted || !window.AudioContext) return null;
    audio ??= new AudioContext();
    if (audio.state === 'suspended') audio.resume();
    return audio;
  }

  function tone(type, notes, start, length, volume, filter) {
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.type = type;
    notes.forEach(([at, frequency], i) => {
      if (i) oscillator.frequency.linearRampToValueAtTime(frequency, start + at);
      else oscillator.frequency.setValueAtTime(frequency, start);
    });
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(volume, start + Math.min(0.08, length / 4));
    gain.gain.setValueAtTime(volume, start + length * 0.6);
    gain.gain.linearRampToValueAtTime(0.0001, start + length);
    let output = oscillator;
    if (filter) {
      const lowpass = audio.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.value = filter;
      oscillator.connect(lowpass);
      output = lowpass;
    }
    output.connect(gain).connect(audio.destination);
    oscillator.start(start);
    oscillator.stop(start + length);
  }

  const sound = {
    get muted() { return muted; },
    toggle() {
      muted = !muted;
      localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
      if (muted) audio?.suspend();
    },
    // Water en lucht die onder druk ontsnappen: ruis die langzaam lager wordt.
    launch(seconds) {
      if (!ready()) return;
      const start = audio.currentTime;
      const buffer = audio.createBuffer(1, audio.sampleRate * seconds, audio.sampleRate);
      const samples = buffer.getChannelData(0);
      for (let i = 0; i < samples.length; i += 1) samples[i] = Math.random() * 2 - 1;
      const noise = audio.createBufferSource();
      noise.buffer = buffer;
      const band = audio.createBiquadFilter();
      band.type = 'bandpass';
      band.Q.value = 0.7;
      band.frequency.setValueAtTime(700, start);
      band.frequency.linearRampToValueAtTime(2600, start + 0.25);
      band.frequency.exponentialRampToValueAtTime(350, start + seconds);
      const gain = audio.createGain();
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.35, start + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.02, start + seconds);
      noise.connect(band).connect(gain).connect(audio.destination);
      noise.start(start);
      tone('sine', [[0, 180], [0.18, 60]], start, 0.2, 0.3); // plop bij het loskomen
    },
    land() {
      if (!ready()) return;
      const start = audio.currentTime;
      tone('sine', [[0, 110], [0.15, 45]], start, 0.18, 0.35);
      [523, 659, 784, 1047].forEach((note, i) => tone('square', [[0, note]], start + 0.3 + i * 0.14, i === 3 ? 0.5 : 0.14, 0.05));
    },
    moo() {
      if (!ready()) return;
      const start = audio.currentTime;
      tone('sawtooth', [[0, 125], [0.25, 165], [0.8, 150], [1.2, 105]], start, 1.25, 0.16, 520);
    },
  };

  window.astrorafFarm = { drawLandscape, sound, buildParachute: () => spriteCanvas(CHUTE) };
})();

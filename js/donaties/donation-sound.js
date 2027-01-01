// Het geluid bij de donaties (zie donation.js), volledig door de browser zelf gemaakt.
(() => {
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

  // Speelt één klank.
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

  window.astrorafSound = {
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
    // De parachute klapt open: een doffe plof en daarna wapperende stof.
    parachute() {
      if (!ready()) return;
      const start = audio.currentTime;
      const buffer = audio.createBuffer(1, audio.sampleRate * 0.9, audio.sampleRate);
      const samples = buffer.getChannelData(0);
      for (let i = 0; i < samples.length; i += 1) {
        const time = i / audio.sampleRate;
        const flap = time < 0.12 ? 1 : 0.35 * (0.5 + 0.5 * Math.sin(time * 85)) * (1 - time / 0.9);
        samples[i] = (Math.random() * 2 - 1) * flap;
      }
      const noise = audio.createBufferSource();
      noise.buffer = buffer;
      const lowpass = audio.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.setValueAtTime(1800, start);
      lowpass.frequency.exponentialRampToValueAtTime(600, start + 0.9);
      const gain = audio.createGain();
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.6, start + 0.02);
      gain.gain.linearRampToValueAtTime(0.0001, start + 0.9);
      noise.connect(lowpass).connect(gain).connect(audio.destination);
      noise.start(start);
      tone('sine', [[0, 150], [0.2, 55]], start, 0.24, 0.45);
    },
    // Aftellen, gerommel en een lange vlucht door de ruimte.
    superLaunch(countdown, flight) {
      if (!ready()) return;
      const start = audio.currentTime;
      [0, 1, 2].forEach((i) => tone('square', [[0, 440]], start + (i * countdown) / 3, 0.18, 0.06));
      tone('square', [[0, 880]], start + countdown, 0.5, 0.07);
      tone('sawtooth', [[0, 38], [countdown, 62], [countdown + 1.4, 110]], start, countdown + 1.5, 0.22, 180);
      setTimeout(() => window.astrorafSound.launch(flight), countdown * 1000);
      [392, 523, 659, 784, 659, 784, 1047, 1319].forEach((note, i) => {
        tone('triangle', [[0, note]], start + countdown + 1.4 + i * 0.22, 0.24, 0.09);
      });
    },
    fireworks() {
      if (!ready()) return;
      const start = audio.currentTime;
      [0, 0.35, 0.8].forEach((at) => tone('sine', [[0, 130], [0.25, 40]], start + at, 0.3, 0.35));
      [523, 659, 784, 1047, 784, 1047, 1319].forEach((note, i) => tone('triangle', [[0, note]], start + 0.3 + i * 0.16, i === 6 ? 0.8 : 0.18, 0.09));
    },
    // Een gek geluidje als je op een dier of ding klikt: hoe groter, hoe lager.
    pop(size) {
      if (!ready()) return;
      const note = 26000 / (size + 35);
      tone('triangle', [[0, note * 0.7], [0.09, note * 1.5], [0.2, note]], audio.currentTime, 0.24, 0.16);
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
})();

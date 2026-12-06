/**
 * SPROLL sound: everything is synthesised with Web Audio at runtime, so there
 * are no audio files to download or license.
 *
 * - Music: a gentle generative garden loop: soft marimba-like plucks on a
 *   pentatonic scale over a slow, warm chord pad, with a feedback echo and the
 *   occasional bird chirp. Scheduled with a short look-ahead timer.
 * - SFX: roll clack, select tick, merge pluck, goal bell, finish jingle,
 *   bump thud, hint sparkle.
 *
 * Browsers only allow audio after a user gesture, so the context is created on
 * the first pointer/key event. Audio pauses while the page is hidden.
 */

export type Sfx =
  | 'roll'
  | 'land'
  | 'select'
  | 'merge'
  | 'goal'
  | 'finish'
  | 'bump'
  | 'hint'
  | 'slide'
  | 'burn'
  | 'stick';

const KEY = 'sproll:sound';
const MUSIC_LEVEL = 0.16;
const SFX_LEVEL = 0.4;

// C major pentatonic across two octaves (Hz)
const SCALE = [
  261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0,
];
// I – vi – IV – V, as low pad voicings (Hz)
const CHORDS = [
  [130.81, 196.0, 329.63], // C
  [110.0, 164.81, 261.63], // Am
  [87.31, 174.61, 261.63], // F
  [98.0, 146.83, 246.94], // G
];
const BEAT = 60 / 76; // seconds per beat at 76 bpm

type Engine = {
  ctx: AudioContext;
  master: GainNode;
  music: GainNode;
  sfx: GainNode;
  echo: GainNode;
  timer: number | undefined;
  nextBeat: number;
  beat: number;
  lastNote: number;
};

let engine: Engine | null = null;
let enabled = readEnabled();
const listeners = new Set<(on: boolean) => void>();

function readEnabled(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
}

const AudioCtor = (): typeof AudioContext | undefined =>
  typeof window === 'undefined'
    ? undefined
    : (window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext);

const createEngine = (): Engine | null => {
  const Ctor = AudioCtor();
  if (!Ctor) return null;
  const ctx = new Ctor();
  const master = ctx.createGain();
  master.gain.value = 1;
  master.connect(ctx.destination);
  const music = ctx.createGain();
  music.gain.value = 0;
  music.connect(master);
  const sfx = ctx.createGain();
  sfx.gain.value = SFX_LEVEL;
  sfx.connect(master);
  // feedback echo shared by plucks and birds
  const delay = ctx.createDelay(1);
  delay.delayTime.value = BEAT * 0.75;
  const feedback = ctx.createGain();
  feedback.gain.value = 0.32;
  const tone = ctx.createBiquadFilter();
  tone.type = 'lowpass';
  tone.frequency.value = 2200;
  const echo = ctx.createGain();
  echo.gain.value = 0.5;
  echo.connect(delay);
  delay.connect(tone);
  tone.connect(feedback);
  feedback.connect(delay);
  tone.connect(music);
  return {
    ctx,
    master,
    music,
    sfx,
    echo,
    timer: undefined,
    nextBeat: 0,
    beat: 0,
    lastNote: 4,
  };
};

/* ------------------------------------------------------------- voices */

/** Marimba-ish pluck: sine + soft octave partial, fast decay. */
const pluck = (
  e: Engine,
  out: AudioNode,
  freq: number,
  t: number,
  vol: number,
  len = 1.1
) => {
  const { ctx } = e;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  g.connect(out);
  for (const [mult, amp] of [
    [1, 1],
    [4, 0.12],
  ] as const) {
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = freq * mult;
    const og = ctx.createGain();
    og.gain.value = amp;
    o.connect(og);
    og.connect(g);
    o.start(t);
    o.stop(t + len + 0.05);
  }
};

/** Warm pad chord: detuned triangles through a low-pass, slow swell. */
const pad = (e: Engine, freqs: readonly number[], t: number, len: number) => {
  const { ctx } = e;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 900;
  filter.Q.value = 0.4;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(0.11, t + len * 0.35);
  g.gain.linearRampToValueAtTime(0.0001, t + len + 0.6);
  filter.connect(g);
  g.connect(e.music);
  for (const f of freqs)
    for (const detune of [-6, 6]) {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = f;
      o.detune.value = detune;
      o.connect(filter);
      o.start(t);
      o.stop(t + len + 0.7);
    }
};

/** Short swept-sine bird chirp (two or three notes). */
const chirp = (e: Engine, t: number) => {
  const { ctx } = e;
  const base = 2600 + Math.random() * 1200;
  const notes = 2 + Math.floor(Math.random() * 2);
  for (let i = 0; i < notes; i++) {
    const s = t + i * 0.11;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(base, s);
    o.frequency.exponentialRampToValueAtTime(base * 1.45, s + 0.06);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, s);
    g.gain.exponentialRampToValueAtTime(0.05, s + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, s + 0.08);
    o.connect(g);
    g.connect(e.music);
    g.connect(e.echo);
    o.start(s);
    o.stop(s + 0.1);
  }
};

/** Filtered noise burst (wooden clack / thud). */
const noise = (
  e: Engine,
  t: number,
  freq: number,
  len: number,
  vol: number
) => {
  const { ctx } = e;
  const buf = ctx.createBuffer(
    1,
    Math.ceil(ctx.sampleRate * len),
    ctx.sampleRate
  );
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++)
    d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = 2.5;
  const g = ctx.createGain();
  g.gain.value = vol;
  src.connect(f);
  f.connect(g);
  g.connect(e.sfx);
  src.start(t);
};

/* -------------------------------------------------------------- music */

/** Schedule beats up to ~0.4 s ahead. One bar = 4 beats; chord changes every 2 bars. */
const scheduleMusic = (e: Engine) => {
  const ahead = e.ctx.currentTime + 0.4;
  while (e.nextBeat < ahead) {
    const t = e.nextBeat;
    const b = e.beat;
    if (b % 8 === 0) pad(e, CHORDS[(b / 8) % CHORDS.length]!, t, BEAT * 8);
    // sparse melody on eighth notes: a gentle random walk on the pentatonic scale
    for (const half of [0, 0.5]) {
      if (Math.random() < (half === 0 ? 0.55 : 0.22)) {
        e.lastNote = Math.max(
          0,
          Math.min(
            SCALE.length - 1,
            e.lastNote + Math.round((Math.random() - 0.5) * 4)
          )
        );
        const at = t + half * BEAT + (Math.random() - 0.5) * 0.012;
        const out = Math.random() < 0.5 ? e.echo : e.music;
        pluck(e, e.music, SCALE[e.lastNote]!, at, 0.085, 1.3);
        if (out === e.echo) pluck(e, e.echo, SCALE[e.lastNote]!, at, 0.05, 0.9);
      }
    }
    if (Math.random() < 0.035) chirp(e, t + Math.random() * BEAT);
    e.beat += 1;
    e.nextBeat += BEAT;
  }
};

const startMusic = (e: Engine) => {
  if (e.timer !== undefined) return;
  e.nextBeat = e.ctx.currentTime + 0.1;
  e.music.gain.cancelScheduledValues(e.ctx.currentTime);
  e.music.gain.setTargetAtTime(MUSIC_LEVEL, e.ctx.currentTime, 1.2);
  e.timer = window.setInterval(() => scheduleMusic(e), 120);
  scheduleMusic(e);
};

const stopMusic = (e: Engine) => {
  e.music.gain.setTargetAtTime(0, e.ctx.currentTime, 0.25);
  window.clearInterval(e.timer);
  e.timer = undefined;
};

/* ---------------------------------------------------------------- api */

const ensure = (): Engine | null => {
  if (!engine) engine = createEngine();
  if (engine && engine.ctx.state === 'suspended' && !document.hidden)
    void engine.ctx.resume();
  return engine;
};

/** Play a sound effect (no-op when muted or before the first gesture). */
export const sfx = (name: Sfx) => {
  if (!enabled || !engine) return;
  const e = engine;
  const t = e.ctx.currentTime + 0.01;
  switch (name) {
    case 'roll':
      // soft tumble while the die turns over
      noise(e, t, 420, 0.16, 0.45);
      break;
    case 'land':
      // wooden clack as it lands
      noise(e, t, 900, 0.07, 1.4);
      noise(e, t + 0.05, 650, 0.05, 0.7);
      break;
    case 'select':
      pluck(e, e.sfx, 1046.5, t, 0.12, 0.18);
      break;
    case 'merge':
      [523.25, 659.25, 783.99].forEach((f, i) =>
        pluck(e, e.sfx, f, t + i * 0.07, 0.28, 0.9)
      );
      break;
    case 'goal':
      pluck(e, e.sfx, 1318.5, t, 0.3, 1.4);
      pluck(e, e.sfx, 1975.5, t + 0.05, 0.14, 1.2);
      break;
    case 'finish':
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) =>
        pluck(e, e.sfx, f, t + i * 0.11, 0.3, 1.4)
      );
      break;
    case 'bump':
      noise(e, t, 180, 0.12, 2);
      break;
    case 'hint':
      [1567.98, 2093.0].forEach((f, i) =>
        pluck(e, e.sfx, f, t + i * 0.06, 0.12, 0.5)
      );
      break;
    case 'burn':
      // goo: a bubbly bloop and a fizz
      pluck(e, e.sfx, 330, t, 0.22, 0.7);
      pluck(e, e.sfx, 247, t + 0.09, 0.18, 0.6);
      noise(e, t + 0.05, 2800, 0.4, 0.22);
      break;
    case 'stick':
      // a wet squelch
      noise(e, t, 260, 0.18, 1.2);
      noise(e, t + 0.06, 520, 0.1, 0.5);
      break;
    case 'slide':
      // a soft icy "shhh" and a glassy ping
      noise(e, t, 3200, 0.32, 0.3);
      pluck(e, e.sfx, 2637.0, t + 0.04, 0.08, 0.35);
      break;
  }
};

export const isSoundOn = () => enabled;

export const setSoundOn = (on: boolean) => {
  enabled = on;
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {
    /* storage may be unavailable */
  }
  const e = on ? ensure() : engine;
  if (e) {
    if (on) startMusic(e);
    else stopMusic(e);
  }
  listeners.forEach((l) => l(on));
};

export const onSoundChange = (l: (on: boolean) => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** Install once: start audio on the first gesture; pause while hidden. */
export const initSound = () => {
  const unlock = () => {
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
    if (!enabled) return;
    const e = ensure();
    if (e) startMusic(e);
  };
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);
  document.addEventListener('visibilitychange', () => {
    if (!engine) return;
    if (document.hidden) void engine.ctx.suspend();
    else if (enabled) void engine.ctx.resume();
  });
};

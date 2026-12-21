// Small procedural sound kit for Yacht. No audio assets, never throws.

let context: AudioContext | null = null;
let output: GainNode | null = null;
let noiseBuffer: AudioBuffer | null = null;
let muted = false;
let lastBounce = 0;
let lastCupShake = 0;

type AudioContextConstructor = new () => AudioContext;

function audioContextConstructor(): AudioContextConstructor | null {
  if (typeof window === 'undefined') return null;
  const scope = window as unknown as { AudioContext?: AudioContextConstructor; webkitAudioContext?: AudioContextConstructor };
  return scope.AudioContext ?? scope.webkitAudioContext ?? null;
}

function ensure(): { ctx: AudioContext; out: GainNode; noise: AudioBuffer } | null {
  if (muted) return null;
  try {
    if (!context) {
      const Constructor = audioContextConstructor();
      if (!Constructor) return null;
      context = new Constructor();
      output = context.createGain();
      output.gain.value = 0.9;
      output.connect(context.destination);
      const length = Math.floor(context.sampleRate * 0.5);
      noiseBuffer = context.createBuffer(1, length, context.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let index = 0; index < data.length; index++) data[index] = Math.random() * 2 - 1;
    }
    if (!output || !noiseBuffer) return null;
    if (context.state === 'suspended') void context.resume().catch(() => {});
    return { ctx: context, out: output, noise: noiseBuffer };
  } catch { return null; }
}

export function setMuted(value: boolean): void {
  muted = value;
  try {
    if (context && output) output.gain.setTargetAtTime(value ? 0 : 0.9, context.currentTime, 0.015);
  } catch { /* Ignore audio graph failures. */ }
}

export function isMuted(): boolean {
  return muted;
}

function burst(ctx: AudioContext, out: GainNode, noise: AudioBuffer, options: {
  frequency: number; q: number; gain: number; duration: number; delay?: number; type?: BiquadFilterType;
}): void {
  const source = ctx.createBufferSource();
  source.buffer = noise;
  const filter = ctx.createBiquadFilter();
  filter.type = options.type ?? 'bandpass';
  filter.frequency.value = options.frequency;
  filter.Q.value = options.q;
  const envelope = ctx.createGain();
  const start = ctx.currentTime + (options.delay ?? 0);
  const end = start + options.duration;
  envelope.gain.setValueAtTime(0.0001, start);
  envelope.gain.exponentialRampToValueAtTime(Math.max(0.0002, options.gain), start + 0.006);
  envelope.gain.exponentialRampToValueAtTime(0.0001, end);
  source.connect(filter).connect(envelope).connect(out);
  source.start(start);
  source.stop(end + 0.02);
}

function tone(ctx: AudioContext, out: GainNode, options: {
  frequency: number; gain: number; duration: number; delay?: number; type?: OscillatorType; endFrequency?: number;
}): void {
  const oscillator = ctx.createOscillator();
  oscillator.type = options.type ?? 'sine';
  const start = ctx.currentTime + (options.delay ?? 0);
  const end = start + options.duration;
  oscillator.frequency.setValueAtTime(options.frequency, start);
  if (options.endFrequency) oscillator.frequency.exponentialRampToValueAtTime(options.endFrequency, end);
  const envelope = ctx.createGain();
  envelope.gain.setValueAtTime(0.0001, start);
  envelope.gain.exponentialRampToValueAtTime(Math.max(0.0002, options.gain), start + 0.012);
  envelope.gain.exponentialRampToValueAtTime(0.0001, end);
  oscillator.connect(envelope).connect(out);
  oscillator.start(start);
  oscillator.stop(end + 0.02);
}

export function playRollStart(): void {
  const audio = ensure();
  if (!audio) return;
  const { ctx, out, noise } = audio;
  try {
    burst(ctx, out, noise, { frequency: 900, q: 0.7, gain: 0.12, duration: 0.26, type: 'lowpass' });
    burst(ctx, out, noise, { frequency: 2600, q: 0.9, gain: 0.05, duration: 0.16, delay: 0.02 });
    tone(ctx, out, { frequency: 220, gain: 0.03, duration: 0.18, type: 'triangle', endFrequency: 150 });
  } catch { /* Ignore audio graph failures. */ }
}

export function playBounce(intensity: number): void {
  const now = typeof performance === 'undefined' ? 0 : performance.now();
  if (now - lastBounce < 24) return;
  lastBounce = now;
  const audio = ensure();
  if (!audio) return;
  const { ctx, out, noise } = audio;
  const strength = Math.max(0.15, Math.min(1, intensity));
  try {
    burst(ctx, out, noise, {
      frequency: 1150 + strength * 900, q: 1.4, gain: 0.05 + strength * 0.11, duration: 0.055,
    });
    tone(ctx, out, {
      frequency: 170 + strength * 90, gain: 0.035 + strength * 0.04, duration: 0.07,
      type: 'triangle', endFrequency: 120 + strength * 40,
    });
  } catch { /* Ignore audio graph failures. */ }
}

/** Warm muffled leather-cup dice rattle. Rate-limited so continuous shaking stays tactile. */
export function playCupShake(intensity: number): void {
  const now = typeof performance === 'undefined' ? 0 : performance.now();
  if (now - lastCupShake < 75) return;
  lastCupShake = now;
  const audio = ensure();
  if (!audio) return;
  const { ctx, out, noise } = audio;
  const strength = Math.max(0.2, Math.min(1, intensity));
  try {
    // Muffled leather body thump.
    burst(ctx, out, noise, {
      frequency: 520 + strength * 220, q: 0.8, gain: 0.035 + strength * 0.05, duration: 0.05, type: 'lowpass',
    });
    // Two small wooden dice taps clustered inside the cup.
    const tapCount = strength > 0.55 ? 3 : 2;
    for (let tap = 0; tap < tapCount; tap++) {
      const delay = tap * (0.014 + Math.random() * 0.012);
      burst(ctx, out, noise, {
        frequency: 1450 + Math.random() * 700, q: 2.1, gain: (0.014 + strength * 0.02) * (1 - tap * 0.18),
        duration: 0.026, delay,
      });
    }
    tone(ctx, out, {
      frequency: 148 + strength * 70, gain: 0.012 + strength * 0.014, duration: 0.04, type: 'triangle',
      endFrequency: 105 + strength * 30,
    });
  } catch { /* Ignore audio graph failures. */ }
}

/** Soft cascading rattle when the cup tips and spills the dice out. */
export function playCupPour(): void {
  const audio = ensure();
  if (!audio) return;
  const { ctx, out, noise } = audio;
  try {
    for (let index = 0; index < 5; index++) {
      const delay = index * (0.036 + Math.random() * 0.012);
      burst(ctx, out, noise, {
        frequency: 820 + index * 170 + Math.random() * 260, q: 1.5, gain: 0.035 - index * 0.004, duration: 0.05, delay,
      });
      if (index % 2 === 0) {
        tone(ctx, out, {
          frequency: 190 + index * 24, gain: 0.018, duration: 0.05, delay, type: 'triangle', endFrequency: 130,
        });
      }
    }
    burst(ctx, out, noise, { frequency: 420, q: 0.7, gain: 0.03, duration: 0.14, type: 'lowpass', delay: 0.01 });
  } catch { /* Ignore audio graph failures. */ }
}

export function playHold(holding: boolean): void {
  const audio = ensure();
  if (!audio) return;
  const { ctx, out } = audio;
  try {
    tone(ctx, out, {
      frequency: holding ? 620 : 400, gain: 0.06, duration: 0.05,
      type: 'triangle', endFrequency: holding ? 520 : 320,
    });
    tone(ctx, out, { frequency: holding ? 1240 : 800, gain: 0.018, duration: 0.03, type: 'sine' });
  } catch { /* Ignore audio graph failures. */ }
}

export function playScore(points: number): void {
  const audio = ensure();
  if (!audio) return;
  const { ctx, out, noise } = audio;
  const rich = points >= 30;
  try {
    burst(ctx, out, noise, { frequency: 2100, q: 1.6, gain: rich ? 0.09 : 0.06, duration: 0.045 });
    tone(ctx, out, { frequency: rich ? 660 : 520, gain: 0.03, duration: 0.08, type: 'sine' });
    if (rich) tone(ctx, out, { frequency: 880, gain: 0.025, duration: 0.1, delay: 0.05, type: 'sine' });
  } catch { /* Ignore audio graph failures. */ }
}

const SPECIAL_NOTES: Readonly<Record<'yacht' | 'largeStraight' | 'smallStraight' | 'fourOfAKind' | 'fullHouse', readonly number[]>> = {
  yacht: [523.25, 659.25, 783.99, 1046.5],
  largeStraight: [523.25, 659.25, 783.99],
  smallStraight: [587.33, 739.99],
  fourOfAKind: [523.25, 659.25],
  fullHouse: [587.33, 698.46],
};

export function playSpecial(hand: 'yacht' | 'largeStraight' | 'smallStraight' | 'fourOfAKind' | 'fullHouse'): void {
  const audio = ensure();
  if (!audio) return;
  const { ctx, out } = audio;
  const notes = SPECIAL_NOTES[hand];
  try {
    notes.forEach((frequency, index) => {
      tone(ctx, out, {
        frequency, gain: hand === 'yacht' ? 0.06 : 0.045, duration: hand === 'yacht' ? 0.4 : 0.3,
        delay: index * 0.085, type: 'sine',
      });
      tone(ctx, out, { frequency: frequency * 2, gain: 0.012, duration: 0.22, delay: index * 0.085, type: 'triangle' });
    });
  } catch { /* Ignore audio graph failures. */ }
}

export function playFinish(won: boolean | null): void {
  const audio = ensure();
  if (!audio) return;
  const { ctx, out } = audio;
  const chord = won === true ? [392, 493.88, 587.33] : won === false ? [329.63, 392, 493.88] : [349.23, 440, 523.25];
  try {
    chord.forEach((frequency, index) => {
      tone(ctx, out, { frequency, gain: 0.035, duration: 0.8, delay: index * 0.02, type: 'triangle' });
    });
    tone(ctx, out, { frequency: 261.63, gain: 0.025, duration: 0.9, type: 'sine' });
  } catch { /* Ignore audio graph failures. */ }
}

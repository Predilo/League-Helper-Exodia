export type SoundEffect =
  | 'accept'
  | 'draftOffer'
  | 'lock'
  | 'ban'
  | 'playAgain'
  | 'loot'
  | 'preset'
  | 'error';

let soundEnabled = true;
let audioCtx: AudioContext | null = null;

export function setSoundEnabled(enabled: boolean): void {
  soundEnabled = enabled;
}

export function isSoundEnabled(): boolean {
  return soundEnabled;
}

function getContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

interface ToneStep {
  freq: number;
  start: number;
  duration: number;
  gain: number;
  type?: OscillatorType;
  endFreq?: number;
}

function playTones(steps: ToneStep[]): void {
  const ctx = getContext();
  if (!ctx) return;
  const now = ctx.currentTime;

  for (const step of steps) {
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = step.type ?? 'triangle';

    const t0 = now + step.start;
    const tEnd = t0 + step.duration;
    osc.frequency.setValueAtTime(step.freq, t0);
    if (step.endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(40, step.endFreq),
        tEnd
      );
    }

    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.linearRampToValueAtTime(step.gain, t0 + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, tEnd);

    osc.connect(amp);
    amp.connect(ctx.destination);
    osc.start(t0);
    osc.stop(tEnd + 0.02);
  }
}

const SOUND_RECIPES: Record<SoundEffect, ToneStep[]> = {
  // Bright ascending Hextech chime (Auto-Accept / invite accepted)
  accept: [
    { freq: 523.25, start: 0, duration: 0.14, gain: 0.11, type: 'sine' },
    { freq: 659.25, start: 0.08, duration: 0.18, gain: 0.11, type: 'triangle' },
    { freq: 783.99, start: 0.16, duration: 0.28, gain: 0.09, type: 'sine' },
  ],
  // Shimmering 3-card reveal arpeggio (Arena Draft 3 opens)
  draftOffer: [
    { freq: 392.0, start: 0, duration: 0.22, gain: 0.09, type: 'triangle' },
    { freq: 587.33, start: 0.09, duration: 0.24, gain: 0.09, type: 'triangle' },
    { freq: 880.0, start: 0.18, duration: 0.34, gain: 0.1, type: 'sine' },
  ],
  // Confident lock-in double hit (Pick / Draft lock / Bench swap)
  lock: [
    {
      freq: 293.66,
      endFreq: 220,
      start: 0,
      duration: 0.11,
      gain: 0.12,
      type: 'triangle',
    },
    { freq: 587.33, start: 0.04, duration: 0.24, gain: 0.08, type: 'sine' },
  ],
  // Subtle muted descending pulse (Auto-Ban)
  ban: [
    {
      freq: 330.0,
      endFreq: 233.08,
      start: 0,
      duration: 0.16,
      gain: 0.08,
      type: 'sine',
    },
  ],
  // Soft lobby return blip (Auto Play Again)
  playAgain: [
    { freq: 440.0, start: 0, duration: 0.09, gain: 0.07, type: 'sine' },
    { freq: 587.33, start: 0.08, duration: 0.14, gain: 0.07, type: 'sine' },
  ],
  // Crisp gold sparkle triad (Disenchant / Open capsules)
  loot: [
    { freq: 659.25, start: 0, duration: 0.14, gain: 0.08, type: 'sine' },
    { freq: 783.99, start: 0.06, duration: 0.16, gain: 0.08, type: 'sine' },
    { freq: 1046.5, start: 0.12, duration: 0.3, gain: 0.09, type: 'triangle' },
  ],
  // Delicate UI tick (Preset apply / save)
  preset: [
    { freq: 523.25, start: 0, duration: 0.07, gain: 0.06, type: 'sine' },
    { freq: 698.46, start: 0.045, duration: 0.1, gain: 0.05, type: 'sine' },
  ],
  // Gentle low warning note
  error: [
    {
      freq: 220,
      endFreq: 185,
      start: 0,
      duration: 0.18,
      gain: 0.08,
      type: 'triangle',
    },
  ],
};

export function playSound(effect: SoundEffect, force = false): void {
  if (!soundEnabled && !force) return;
  try {
    playTones(SOUND_RECIPES[effect]);
  } catch {
    // Ignore audio errors in environments without audio output
  }
}

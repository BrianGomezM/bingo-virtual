import confetti from 'canvas-confetti';

/** Confeti dorado y de colores B-I-N-G-O. */
export function celebrate(big = true) {
  const colors = ['#fbbf24', '#2f7cf6', '#ef4444', '#a855f7', '#16b364', '#f59e0b', '#ffffff'];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) return;
  const end = Date.now() + (big ? 2600 : 900);
  const frame = () => {
    confetti({ particleCount: 6, angle: 60, spread: 70, origin: { x: 0, y: 0.7 }, colors, zIndex: 9999 });
    confetti({ particleCount: 6, angle: 120, spread: 70, origin: { x: 1, y: 0.7 }, colors, zIndex: 9999 });
    if (Date.now() < end) requestAnimationFrame(frame);
  };
  confetti({ particleCount: big ? 160 : 60, spread: 100, origin: { y: 0.45 }, colors, zIndex: 9999 });
  frame();
}

export function vibrate(pattern: number | number[]) {
  // No existe en iPhone: allí el aviso es visual.
  if ('vibrate' in navigator) {
    try {
      navigator.vibrate(pattern);
    } catch {
      /* ignorar */
    }
  }
}

// ───────── Sonidos sintetizados (sin archivos, sin internet) ─────────

let ctx: AudioContext | null = null;

/** Debe llamarse desde un toque del usuario (política de autoplay). */
export function unlockAudio() {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
  } catch {
    ctx = null;
  }
}

function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', gain = 0.18) {
  if (!ctx) return;
  const t0 = ctx.currentTime + start;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

export const sfx = {
  ding() {
    tone(1318.5, 0, 0.5, 'sine', 0.16);
    tone(1975.5, 0.06, 0.6, 'sine', 0.08);
  },
  pop() {
    tone(660, 0, 0.12, 'triangle', 0.12);
  },
  bingo() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, i * 0.09, 0.35, 'triangle', 0.16));
  },
  fanfare() {
    [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5].forEach((f, i) =>
      tone(f, i * 0.13, i === 5 ? 0.9 : 0.25, 'sawtooth', 0.07),
    );
  },
  sad() {
    tone(392, 0, 0.3, 'triangle', 0.12);
    tone(311.13, 0.28, 0.6, 'triangle', 0.12);
  },
};

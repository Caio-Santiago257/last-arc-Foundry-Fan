// Procedural JRPG menu sounds (Web Audio, no audio files). Every sound is
// synthesised on demand: a soft cursor tick, a crystal chime when something
// is picked, a rising arpeggio on confirm, a low buzz when a locked option is
// clicked and a short original fanfare for a level up.

const SYSTEM_ID = "last-arc-analogue";
let context = null;
let lastHover = 0;

function audio() {
  if (context) return context.state === "suspended" ? (context.resume().catch(() => {}), context) : context;
  const AudioContextClass = globalThis.AudioContext ?? globalThis.webkitAudioContext;
  if (!AudioContextClass) return null;
  context = new AudioContextClass();
  return context;
}

function enabled() {
  try { return game.settings.get(SYSTEM_ID, "uiSounds") !== false; } catch { return true; }
}

function masterVolume() {
  let volume = 0.5;
  try { volume = Number(game.settings.get("core", "globalInterfaceVolume") ?? 0.5); } catch { /* setting missing in old cores */ }
  return Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0.5));
}

/** One enveloped oscillator note. */
function tone(ctx, out, { freq, start = 0, duration = 0.2, type = "sine", gain = 0.2, attack = 0.005, slideTo = null, detune = 0 }) {
  const t0 = ctx.currentTime + start;
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  osc.detune.value = detune;
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + duration);
  env.gain.setValueAtTime(0.0001, t0);
  env.gain.exponentialRampToValueAtTime(gain, t0 + attack);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(env).connect(out);
  osc.start(t0);
  osc.stop(t0 + duration + 0.05);
}

/** Filtered noise burst, used for whooshes and sparkle tails. */
function noise(ctx, out, { start = 0, duration = 0.3, gain = 0.05, from = 800, to = 4000, q = 1.2 }) {
  const t0 = ctx.currentTime + start;
  const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.Q.value = q;
  filter.frequency.setValueAtTime(from, t0);
  filter.frequency.exponentialRampToValueAtTime(to, t0 + duration);
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t0);
  env.gain.exponentialRampToValueAtTime(gain, t0 + duration * 0.3);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  source.connect(filter).connect(env).connect(out);
  source.start(t0);
  source.stop(t0 + duration + 0.05);
}

const note = semitonesFromA4 => 440 * 2 ** (semitonesFromA4 / 12);

const SOUNDS = {
  hover(ctx, out) {
    tone(ctx, out, { freq: 2093, duration: 0.05, type: "triangle", gain: 0.05 });
    tone(ctx, out, { freq: 3136, start: 0.012, duration: 0.04, type: "sine", gain: 0.025 });
  },
  select(ctx, out) {
    tone(ctx, out, { freq: note(19), duration: 0.32, type: "triangle", gain: 0.16 });
    tone(ctx, out, { freq: note(26), start: 0.06, duration: 0.42, type: "triangle", gain: 0.14 });
    tone(ctx, out, { freq: note(31), start: 0.12, duration: 0.5, type: "sine", gain: 0.08 });
    noise(ctx, out, { start: 0.02, duration: 0.35, gain: 0.025, from: 5000, to: 9000, q: 4 });
  },
  deselect(ctx, out) {
    tone(ctx, out, { freq: note(24), duration: 0.14, type: "triangle", gain: 0.1, slideTo: note(17) });
  },
  confirm(ctx, out) {
    [3, 7, 10, 15, 19].forEach((step, index) => tone(ctx, out, { freq: note(step + 12), start: index * 0.055, duration: 0.42, type: "triangle", gain: 0.13 }));
    tone(ctx, out, { freq: note(27), start: 0.3, duration: 0.9, type: "sine", gain: 0.09 });
    tone(ctx, out, { freq: note(22), start: 0.3, duration: 0.9, type: "sine", gain: 0.07, detune: 6 });
    noise(ctx, out, { start: 0.25, duration: 0.7, gain: 0.03, from: 6000, to: 12000, q: 3 });
  },
  denied(ctx, out) {
    tone(ctx, out, { freq: 196, duration: 0.11, type: "square", gain: 0.06 });
    tone(ctx, out, { freq: 147, start: 0.1, duration: 0.16, type: "square", gain: 0.06 });
  },
  open(ctx, out) {
    noise(ctx, out, { duration: 0.45, gain: 0.05, from: 400, to: 5200, q: 0.9 });
    tone(ctx, out, { freq: note(10), start: 0.12, duration: 0.5, type: "sine", gain: 0.06 });
    tone(ctx, out, { freq: note(17), start: 0.18, duration: 0.5, type: "sine", gain: 0.05 });
  },
  tab(ctx, out) {
    tone(ctx, out, { freq: 1318, duration: 0.07, type: "triangle", gain: 0.07 });
    tone(ctx, out, { freq: 1760, start: 0.04, duration: 0.07, type: "triangle", gain: 0.05 });
  },
  levelUp(ctx, out) {
    // Original rising motif: two quick pickups, a leap and a held major chord.
    const melody = [[3, 0, 0.1], [7, 0.1, 0.1], [10, 0.2, 0.1], [15, 0.3, 0.32], [14, 0.62, 0.12], [15, 0.74, 0.12], [19, 0.86, 0.9]];
    for (const [step, start, length] of melody) {
      tone(ctx, out, { freq: note(step + 12), start, duration: length + 0.12, type: "square", gain: 0.05 });
      tone(ctx, out, { freq: note(step + 12), start, duration: length + 0.2, type: "triangle", gain: 0.12 });
    }
    for (const step of [3, 7, 10, 15]) tone(ctx, out, { freq: note(step), start: 0.86, duration: 1.2, type: "sawtooth", gain: 0.025 });
    tone(ctx, out, { freq: note(-9), start: 0.86, duration: 1.2, type: "triangle", gain: 0.12 });
    noise(ctx, out, { start: 0.8, duration: 1.1, gain: 0.035, from: 5000, to: 12000, q: 2.5 });
  }
};

/** Play one of the menu sounds by name. Silently does nothing when muted. */
export function playUISound(name) {
  if (!enabled()) return;
  if (name === "hover") {
    const now = performance.now();
    if (now - lastHover < 45) return;
    lastHover = now;
  }
  const ctx = audio();
  const sound = SOUNDS[name];
  if (!ctx || !sound) return;
  const out = ctx.createGain();
  out.gain.value = masterVolume() * 0.9;
  out.connect(ctx.destination);
  try { sound(ctx, out); } catch (error) { console.warn("Last Arc | UI sound failed", error); }
}

export function registerUISoundSettings() {
  game.settings.register(SYSTEM_ID, "uiSounds", {
    name: "LA.SettingUISounds",
    hint: "LA.SettingUISoundsHint",
    scope: "client",
    config: true,
    type: Boolean,
    default: true
  });
}

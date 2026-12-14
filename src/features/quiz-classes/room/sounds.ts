/**
 * Quiz room cues, synthesized with Web Audio (no audio files to download):
 * question whoosh, last-seconds tick, picked, correct cheer, wrong buzz, time's
 * up. The room's sound toggle is remembered on this device.
 */

const KEY = "hallos.quiz.sound";
let ctx: AudioContext | null = null;
let enabled: boolean | null = null;
const listeners = new Set<() => void>();

export function soundOn(): boolean {
  if (enabled === null) {
    try {
      enabled = typeof window === "undefined" ? true : window.localStorage.getItem(KEY) !== "off";
    } catch {
      enabled = true;
    }
  }
  return enabled;
}

export function setSound(on: boolean) {
  enabled = on;
  try {
    window.localStorage.setItem(KEY, on ? "on" : "off");
  } catch {
    // Private mode: the choice lasts for this visit.
  }
  listeners.forEach((l) => l());
}

export function onSoundChange(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function audio(): AudioContext | null {
  if (typeof window === "undefined" || !soundOn()) return null;
  try {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = ctx ?? new Ctor();
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(freq: number, at: number, duration: number, volume = 0.07, type: OscillatorType = "sine", glideTo?: number) {
  const ac = audio();
  if (!ac) return;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  const t = ac.currentTime + at;
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (glideTo) osc.frequency.exponentialRampToValueAtTime(glideTo, t + duration * 0.8);
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(volume, t + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  osc.connect(gain).connect(ac.destination);
  osc.start(t);
  osc.stop(t + duration + 0.02);
}

/** A soft noise sweep for a new question. */
export function playWhoosh() {
  const ac = audio();
  if (!ac) return;
  const length = Math.floor(ac.sampleRate * 0.45);
  const buffer = ac.createBuffer(1, length, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  const source = ac.createBufferSource();
  const filter = ac.createBiquadFilter();
  const gain = ac.createGain();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(400, ac.currentTime);
  filter.frequency.exponentialRampToValueAtTime(2600, ac.currentTime + 0.35);
  gain.gain.setValueAtTime(0.0001, ac.currentTime);
  gain.gain.linearRampToValueAtTime(0.12, ac.currentTime + 0.08);
  gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.45);
  source.buffer = buffer;
  source.connect(filter).connect(gain).connect(ac.destination);
  source.start();
  tone(660, 0.18, 0.22, 0.05, "triangle", 990);
}

/** One tick of the last five seconds (the last one higher). */
export function playTick(last = false) {
  tone(last ? 1320 : 1040, 0, 0.07, 0.05, "square");
}

/** Someone was picked to answer. */
export function playPicked() {
  tone(523, 0, 0.12, 0.07, "triangle");
  tone(784, 0.1, 0.22, 0.07, "triangle");
}

/** A correct answer: a bright rising arpeggio. */
export function playCheer() {
  [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.08, 0.32, 0.07, "triangle"));
  tone(1568, 0.34, 0.5, 0.04, "sine");
}

/** A wrong answer: a short low buzz. */
export function playBuzz() {
  tone(180, 0, 0.32, 0.08, "sawtooth", 140);
}

/** The countdown ran out. */
export function playTimesUp() {
  tone(660, 0, 0.18, 0.07, "sine");
  tone(440, 0.16, 0.4, 0.07, "sine");
}

/** For the host: someone raised a hand (a bright two-note chime, easy to notice). */
export function playHand() {
  tone(880, 0, 0.16, 0.09, "triangle");
  tone(1175, 0.12, 0.28, 0.09, "triangle");
}

/** Someone came into the room (soft, so a rush of joins isn't noisy). */
export function playJoin() {
  tone(740, 0, 0.12, 0.035, "sine", 988);
}

import type { TimerPhase } from "./types";

let audioContext: AudioContext | null = null;
let tickTimer: number | null = null;

function getContext() {
  audioContext ??= new AudioContext();
  return audioContext;
}

export function playAlarm(phase: TimerPhase, volume: number) {
  if (volume <= 0) return;

  const ctx = getContext();
  const now = ctx.currentTime;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.001, volume * 0.18), now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.4);
  gain.connect(ctx.destination);

  const notes = phase === "focus" ? [523.25, 783.99, 1046.5] : phase === "long_break" ? [392, 587.33, 783.99] : [440, 659.25];
  notes.forEach((frequency, index) => {
    const osc = ctx.createOscillator();
    osc.type = index === 0 ? "sine" : "triangle";
    osc.frequency.setValueAtTime(frequency, now + index * 0.16);
    osc.connect(gain);
    osc.start(now + index * 0.16);
    osc.stop(now + 1.45);
  });
}

export function previewAlarm(volume: number) {
  playAlarm("focus", volume);
}

export function setTicking(enabled: boolean, volume: number) {
  if (tickTimer) {
    window.clearInterval(tickTimer);
    tickTimer = null;
  }
  if (!enabled || volume <= 0) return;

  tickTimer = window.setInterval(() => {
    const ctx = getContext();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(Math.max(0.001, volume * 0.018), now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.035);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.04);
  }, 1000);
}

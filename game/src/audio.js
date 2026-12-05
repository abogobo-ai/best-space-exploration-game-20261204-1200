// audio.js — a pocket synthesiser. No sound files: every noise the game
// makes is an oscillator told a pitch and a length — the scan's sonar ping,
// the soft chime of a discovery, the station's till-like clink when ore
// sells. Sound starts only after the player's first press, as browsers ask.

let ctx = null;

function ensure() {
  if (ctx === null) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) ctx = new AC();
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freqFrom, freqTo, seconds, type = 'sine', gainPeak = 0.06, delay = 0) {
  const ac = ensure();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqFrom, t0);
  osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqTo), t0 + seconds);
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(gainPeak, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
  osc.connect(gain).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + seconds + 0.05);
}

export const sound = {
  unlock() { ensure(); },
  scan() { tone(880, 340, 0.5, 'sine', 0.05); },
  scanned() { tone(1320, 1320, 0.07, 'triangle', 0.04); },
  find(big = false) {
    tone(523, 523, 0.12, 'triangle', 0.05);
    tone(659, 659, 0.12, 'triangle', 0.05, 0.09);
    tone(784, 784, big ? 0.34 : 0.2, 'triangle', 0.06, 0.18);
    if (big) tone(1046, 1046, 0.4, 'sine', 0.05, 0.27);
  },
  coin() { tone(990, 1480, 0.09, 'square', 0.03); },
  hurt() { tone(160, 60, 0.22, 'sawtooth', 0.06); },
  dock() { tone(392, 392, 0.1, 'triangle', 0.05); tone(587, 587, 0.16, 'triangle', 0.05, 0.09); },
  chart() { tone(740, 990, 0.14, 'sine', 0.045); },
  complete() {
    tone(523, 523, 0.16, 'triangle', 0.05);
    tone(659, 659, 0.16, 'triangle', 0.05, 0.12);
    tone(784, 784, 0.16, 'triangle', 0.05, 0.24);
    tone(1046, 1046, 0.5, 'sine', 0.06, 0.36);
  },
};

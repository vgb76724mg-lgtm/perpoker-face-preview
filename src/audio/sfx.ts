// 100% original procedural Web Audio SFX + soft saloon piano loop + honky-tonk stingers & coin cascades.
// No samples, no borrowed audio.
import { fuseBoard } from "../lib/fuseBoard";


/** Background tunes only: whisper by half volume, silent at/below 35%. Voices and SFX stay linear. */
function aoaMusicCurve(v: number) {
  v = Number(v);
  if (!isFinite(v)) return 0;
  v = Math.max(0, Math.min(1, v));
  if (v <= 0.35) return 0;
  const t = (v - 0.35) / 0.65;
  return t * t;
}

export type MusicStyle = "saloon" | "lounge";
type Settings = { sfxOn: boolean; musicOn: boolean; volume: number; musicStyle: MusicStyle };
const KEY = "pf_audio_v1";
function jit(span = 0.06) { return 1 + (Math.random() * 2 - 1) * span; }

function load(): Settings {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "{}");
    return {
      sfxOn: typeof raw.sfxOn === "boolean" ? raw.sfxOn : true,
      musicOn: typeof raw.musicOn === "boolean" ? raw.musicOn : true,
      volume: typeof raw.volume === "number" && isFinite(raw.volume) ? Math.max(0, Math.min(1, raw.volume)) : 0.7,
      musicStyle: raw.musicStyle === "lounge" ? "lounge" : "saloon",
    };
  } catch {
    return { sfxOn: true, musicOn: true, volume: 0.7, musicStyle: "saloon" };
  }
}

class Sfx {
  ctx: AudioContext | null = null;
  master: GainNode | null = null;
  musicGain: GainNode | null = null;
  musicFilter: BiquadFilterNode | null = null;
  s: Settings = load();
  listeners = new Set<() => void>();
  musicTimer: number | undefined;
  step = 0;
  unlocked = false;

  constructor() {
    if (typeof window !== "undefined") {
      const onFirst = () => { this.unlock(); };
      window.addEventListener("pointerdown", onFirst, { passive: true });
      window.addEventListener("touchend", onFirst, { passive: true });
      window.addEventListener("keydown", onFirst);
      window.addEventListener("aoa-music-interval", () => { try { this.syncIntervalMusic(); } catch { /* */ } });
      document.addEventListener("visibilitychange", () => {
        if (document.hidden) this.stopMusic();
        else if (this.unlocked && this.s.musicOn && this.s.sfxOn) this.startMusic();
      });
    }
  }

  private ac(): AudioContext | null {
    if (typeof window === "undefined") return null;
    try {
      if (!this.ctx) {
        const AC = (window as any).AudioContext || (window as any).webkitAudioContext; if (!AC) return null;
        this.ctx = new AC();
        this.master = this.ctx!.createGain();
        this.master.connect(this.ctx!.destination);
        this.musicFilter = this.ctx!.createBiquadFilter();
        this.musicFilter.type = "lowpass";
        this.musicFilter.frequency.value = 2200;
        this.musicGain = this.ctx!.createGain();
        this.musicFilter.connect(this.musicGain).connect(this.master);
        this.apply();
      }
      if (this.ctx!.state === "suspended" && this.unlocked) this.ctx!.resume().catch(() => {});
      return this.ctx;
    } catch { return null; }
  }

  getContext() { return this.ac(); }
  unlock() {
    this.unlocked = true;
    const c = this.ac();
    if (c && c.state === "suspended") c.resume().catch(() => {});
    if (this.s.musicOn && this.s.sfxOn) this.startMusic();
  }
  apply() {
    if (this.master) this.master.gain.value = this.s.sfxOn ? this.s.volume : 0;
    if (this.musicGain) {
      const v = this.s.volume;
      const comp = v > 0 ? aoaMusicCurve(v) / v : 0;
      this.musicGain.gain.value = this.s.musicOn && this.s.sfxOn ? 0.13 * comp : 0;
    }
  }
  set(p: Partial<Settings>) {
    const prevStyle = this.s.musicStyle;
    this.s = { ...this.s, ...p };
    try { localStorage.setItem(KEY, JSON.stringify(this.s)); } catch { /* */ }
    this.apply();
    if (this.s.musicOn && this.s.sfxOn && this.unlocked) {
      if (prevStyle !== this.s.musicStyle) { this.stopMusic(); this.step = 0; }
      this.startMusic();
    } else {
      this.stopMusic();
    }
    this.listeners.forEach((l) => l());
  }
  subscribe(l: () => void) { this.listeners.add(l); return () => { this.listeners.delete(l); }; }

  private tone(freq: number, dur: number, type: OscillatorType, gain: number, when = 0, slideTo?: number, dest?: AudioNode) {
    const c = this.ac(); if (!c || !this.master) return;
    try {
      const t = c.currentTime + when; const o = c.createOscillator(); const g = c.createGain();
      o.type = type; o.frequency.setValueAtTime(freq, t); if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(dest || this.master); o.start(t); o.stop(t + dur + 0.02);
    } catch { /* ignore headless audio limits */ }
  }
  private noise(dur: number, gain: number, when = 0, hp = 1800, bp?: number) {
    const c = this.ac(); if (!c || !this.master) return;
    try {
      const len = Math.max(1, Math.floor(c.sampleRate * dur)); const buf = c.createBuffer(1, len, c.sampleRate); const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
      const src = c.createBufferSource(); src.buffer = buf; const f = c.createBiquadFilter(); f.type = bp ? "bandpass" : "highpass"; f.frequency.value = bp || hp;
      const g = c.createGain(); g.gain.value = gain; src.connect(f).connect(g).connect(this.master); src.start(c.currentTime + when);
    } catch { /* ignore */ }
  }
  /** Honky-tonk upright saloon piano note (slightly detuned twin strings + crisp hammer attack). */
  private saloonNote(freq: number, dur: number, gain: number, when = 0, dest?: AudioNode) {
    const d = dest || this.master;
    if (!d) return;
    this.tone(freq * 0.9965, dur, "triangle", gain * 0.65, when, undefined, d);
    this.tone(freq * 1.0038, dur, "triangle", gain * 0.65, when, undefined, d);
    this.tone(freq * 2, Math.min(dur * 0.45, 0.14), "sine", gain * 0.2, when, undefined, d);
  }
  private ok() { return this.s.sfxOn && this.s.volume > 0.001; }

  deal(n = 1) {
    if (!this.ok()) return;
    for (let i = 0; i < n; i++) {
      const j = jit(0.06);
      this.noise(0.06, 0.46, i * 0.09, 2500 * j);
      this.tone(900 * j, 0.03, "triangle", 0.05, i * 0.09, 560 * j);
    }
  }
  chips(n = 3) {
    if (!this.ok()) return;
    for (let i = 0; i < n; i++) {
      const j = jit(0.06);
      const w = i * 0.055 + Math.random() * 0.02;
      this.tone((2600 + Math.random() * 800) * j, 0.07, "sine", 0.12, w);
      this.tone((4100 + Math.random() * 550) * j, 0.05, "sine", 0.06, w);
      this.noise(0.03, 0.2, w, 5000 * j);
    }
  }
  knock() { if (!this.ok()) return; for (const w of [0, 0.13]) { this.tone(150 * jit(0.05), 0.09, "sine", 0.5, w, 70); this.noise(0.04, 0.35, w, 0, 900); } }
  fold() { if (!this.ok()) return; this.noise(0.16, 0.25, 0, 0, 1200 * jit(0.06)); }
  flick() {
    if (!this.ok()) return;
    const j = jit(0.06);
    this.noise(0.07, 0.52, 0, 2200 * j);
    this.noise(0.05, 0.34, 0.05, 3200 * j);
    this.tone(1200 * j, 0.04, "triangle", 0.06, 0.02);
  }
  setDown() { if (!this.ok()) return; this.noise(0.09, 0.28, 0, 0, 1400 * jit(0.06)); this.tone(180 * jit(0.05), 0.06, "sine", 0.12, 0, 90); }
  pop() { if (!this.ok()) return; this.tone(600 * jit(0.06), 0.08, "sine", 0.2, 0, 1200); }
  yourTurn() { if (!this.ok()) return; this.tone(880, 0.12, "triangle", 0.18); this.tone(1320, 0.16, "triangle", 0.15, 0.1); }
  allIn() { if (!this.ok()) return; for (let i = 0; i < 6; i++) this.tone(90, 0.12, "sine", 0.7, i * 0.07, 50); this.noise(0.5, 0.25, 0.42, 3000); [196, 247, 294, 392].forEach((f, i) => this.tone(f, 0.6, "sawtooth", 0.07, 0.45 + i * 0.02)); }
  win() { if (!this.ok()) return; [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.35, "triangle", 0.16, i * 0.08)); this.chips(5); }
  fanfare() { if (!this.ok()) return; [392, 523, 659, 784, 659, 1047].forEach((f, i) => this.tone(f, 0.3, "square", 0.06, i * 0.11)); }
  /** Soft velvet felt thump + gentle slide-away swoosh (never a harsh buzzer). */
  bust() {
    if (!this.ok()) return;
    const j = jit(0.05);
    this.tone(116 * j, 0.18, "sine", 0.25, 0, 56 * j);
    this.tone(180 * j, 0.14, "triangle", 0.085, 0.03, 96 * j);
    this.noise(0.18, 0.13, 0.05, 0, 600 * j);
  }

  caneTapCount = 0;
  caneTap() {
    this.caneTapCount++;
    if (!this.ok()) return;
    for (const w of [0, 0.17]) {
      this.tone(1850, 0.035, "triangle", 0.14, w, 900);
      this.tone(620, 0.05, "sine", 0.1, w, 380);
      this.noise(0.028, 0.2, w, 0, 2600);
    }
  }

  coinCascade(big = false, delay = 0) {
    if (!this.ok()) return;
    const count = big ? 16 : 8;
    const span = big ? 1.85 : 1.05;
    for (let i = 0; i < count; i++) {
      const w = delay + (i / count) * span + Math.random() * 0.06;
      const base = (3100 + Math.random() * 1400) * jit(0.05);
      this.tone(base, 0.11, "sine", big ? 0.11 : 0.09, w);
      this.tone(base * 1.48, 0.08, "sine", 0.055, w + 0.008);
      this.noise(0.025, 0.14, w, 5800);
    }
  }

  saloonWin(big = false) {
    if (!this.ok()) return;
    if (!fuseBoard.get().saloonSfxOn) { this.win(); return; }
    const bass: [number, number][] = big
      ? [[130.8, 0], [196, 0.26], [146.8, 0.52], [196, 0.78], [130.8, 1.04], [164.8, 1.3], [196, 1.56], [130.8, 1.85]]
      : [[130.8, 0], [196, 0.28], [146.8, 0.56], [196, 0.84], [130.8, 1.15]];
    const lead: [number, number, number][] = big
      ? [[523.3, 0.02, 0.18], [659.3, 0.16, 0.18], [784, 0.3, 0.2], [880, 0.48, 0.18], [784, 0.66, 0.22], [659.3, 0.88, 0.18], [784, 1.06, 0.2], [1046.5, 1.28, 0.35], [987.8, 1.58, 0.18], [1046.5, 1.82, 0.55]]
      : [[523.3, 0.02, 0.18], [659.3, 0.18, 0.18], [784, 0.36, 0.2], [659.3, 0.58, 0.18], [784, 0.76, 0.2], [1046.5, 1.05, 0.48]];
    for (const [f, w] of bass) this.saloonNote(f, 0.24, 0.14, w);
    for (const [f, w, d] of lead) this.saloonNote(f, d, 0.16, w);
    const endAt = big ? 1.85 : 1.12;
    [523.3, 659.3, 784, 1046.5].forEach((f, idx) => this.saloonNote(f, 0.65, 0.1, endAt + idx * 0.015));
    this.coinCascade(big, 0.28);
  }

  saloonDealSting(handNo: number) {
    if (!this.ok() || !fuseBoard.get().saloonSfxOn) return;
    if (handNo <= 0 || handNo % 3 !== 1) return;
    const riff: [number, number, number][] = [
      [196, 0.12, 0.22], [392, 0.24, 0.16], [493.9, 0.38, 0.16], [587.3, 0.52, 0.18],
      [659.3, 0.72, 0.22], [587.3, 0.96, 0.18], [523.3, 1.14, 0.42],
    ];
    for (const [f, w, d] of riff) this.saloonNote(f, d, 0.11, w);
  }

  /** Background music: soft upright Saloon Piano (default) or Late-Night Lounge. */
  startMusic() {
    return; // dropped (Gavin, 27 Dec 2026): no saloon/lounge background loop in this game
    if (typeof window !== "undefined" && (window as any).__aoaMusicInterval === false) return; // interval-only music (27 Dec 2026)
    if (this.musicTimer || !this.unlocked || !this.ac() || !this.musicFilter!) return;
    if ((window as any).__studioRagtimeOn) return; // additions layer: original studio ragtime replaces the browser piano loop while it is on
    if (this.s.musicStyle === "lounge") {
      const chords = [[220, 261.6, 329.6, 392], [174.6, 220, 261.6, 329.6], [196, 246.9, 293.7, 349.2], [164.8, 207.7, 246.9, 329.6]];
      const bass = [110, 130.8, 146.8, 164.8, 87.3, 98, 110, 130.8, 98, 123.5, 146.8, 123.5, 82.4, 103.8, 123.5, 103.8];
      const tick = () => {
        if (!this.s.musicOn || !this.s.sfxOn || !this.musicFilter!) return;
        const ch = chords[Math.floor(this.step / 4) % 4];
        if (this.step % 4 === 0) ch.forEach((f) => this.tone(f, 2.1, "sine", 0.055, 0, undefined, this.musicFilter!));
        this.tone(bass[this.step % 16], 0.4, "triangle", 0.16, 0, undefined, this.musicFilter!);
        if (this.step % 2 === 1) this.tone(ch[1 + (this.step % 3)] * 2, 0.18, "sine", 0.025, 0.05, undefined, this.musicFilter!);
        this.step++;
      };
      tick();
      this.musicTimer = window.setInterval(tick, 560);
      return;
    }

    // Soft upright Saloon Piano ragtime stride in C -> A7 -> D7 -> G7 (~94 BPM, gentle background level)
    const bars: { bass: [number, number]; chord: number[]; mel: (number | null)[] }[] = [
      { bass: [130.81, 196.0],  chord: [261.63, 329.63, 392.0],  mel: [523.25, null, 659.25, 587.33] }, // C
      { bass: [130.81, 164.81], chord: [261.63, 329.63, 392.0],  mel: [523.25, 587.33, 659.25, null] }, // C
      { bass: [110.0, 164.81],  chord: [220.0, 277.18, 329.63],  mel: [659.25, null, 587.33, 554.37] }, // A7
      { bass: [146.83, 110.0],  chord: [293.66, 369.99, 440.0],  mel: [587.33, null, 523.25, null] },   // D7
      { bass: [98.0, 146.83],   chord: [246.94, 293.66, 392.0],  mel: [587.33, 659.25, 783.99, null] }, // G7
      { bass: [98.0, 123.47],   chord: [246.94, 349.23, 392.0],  mel: [659.25, null, 587.33, 493.88] }, // G7
      { bass: [130.81, 196.0],  chord: [261.63, 329.63, 392.0],  mel: [523.25, null, 392.0, null] },    // C
      { bass: [98.0, 146.83],   chord: [246.94, 293.66, 392.0],  mel: [493.88, 523.25, 587.33, null] }, // G7 turnaround
    ];
    const tick = () => {
      if (!this.s.musicOn || !this.s.sfxOn || !this.musicFilter!) return;
      const bar = bars[Math.floor(this.step / 4) % bars.length];
      const beat = this.step % 4;
      if (beat === 0) this.saloonNote(bar.bass[0], 0.38, 0.24, 0, this.musicFilter!);
      else if (beat === 2) this.saloonNote(bar.bass[1], 0.35, 0.20, 0, this.musicFilter!);
      else bar.chord.forEach((f, idx) => this.saloonNote(f, 0.27, 0.085, idx * 0.01, this.musicFilter!));
      const m = bar.mel[beat];
      if (m) this.saloonNote(m, 0.34, 0.095, 0.018, this.musicFilter!);
      this.step++;
    };
    tick();
    this.musicTimer = window.setInterval(tick, 320); // ~94 BPM relaxed saloon stride
  }

  stopMusic() { if (this.musicTimer) { clearInterval(this.musicTimer); this.musicTimer = undefined; } }

  /** Interval-only music (27 Dec 2026): fade the saloon/lounge loop out cleanly when a hand starts, bring it back between hands. */
  syncIntervalMusic() {
    const interval = typeof window === "undefined" || (window as any).__aoaMusicInterval !== false;
    if (!interval) {
      if (this.musicGain && this.ctx) { try { this.musicGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.15); } catch { /* */ } }
      const t = this.musicTimer;
      window.setTimeout(() => { if ((window as any).__aoaMusicInterval === false && this.musicTimer === t) this.stopMusic(); }, 600);
      return;
    }
    this.apply(); // restore the music level
    if (this.unlocked && this.s.musicOn && this.s.sfxOn && !document.hidden) this.startMusic();
  }
}
export const sfx = new Sfx();
if (typeof window !== "undefined") (window as any).__pfSfx = sfx;

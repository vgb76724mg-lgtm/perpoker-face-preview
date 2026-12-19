// 100% original procedural Web Audio SFX + old-saloon honky-tonk stingers & coin cascades. No samples, no borrowed audio.
import { fuseBoard } from "../lib/fuseBoard";

type Settings = { sfxOn: boolean; musicOn: boolean; volume: number };
const KEY = "pf_audio_v1";
function load(): Settings { try { return { sfxOn: true, musicOn: false, volume: 0.7, ...JSON.parse(localStorage.getItem(KEY) || "{}") }; } catch { return { sfxOn: true, musicOn: false, volume: 0.7 }; } }

class Sfx {
  ctx: AudioContext | null = null; master: GainNode | null = null; musicGain: GainNode | null = null;
  s: Settings = load(); listeners = new Set<() => void>(); musicTimer: number | undefined; step = 0;
  private ac(): AudioContext | null {
    if (typeof window === "undefined") return null;
    try {
      if (!this.ctx) {
        const AC = (window as any).AudioContext || (window as any).webkitAudioContext; if (!AC) return null;
        this.ctx = new AC(); this.master = this.ctx!.createGain(); this.master.connect(this.ctx!.destination);
        this.musicGain = this.ctx!.createGain(); this.musicGain.connect(this.master); this.apply();
      }
      if (this.ctx!.state === "suspended") this.ctx!.resume().catch(() => {});
      return this.ctx;
    } catch { return null; }
  }
  /** Shared kit hook: the game's AudioContext (created on demand after a user gesture). */
  getContext() { return this.ac(); }
  unlock() { this.ac(); if (this.s.musicOn) this.startMusic(); }
  apply() { if (this.master) this.master.gain.value = this.s.volume; if (this.musicGain) this.musicGain.gain.value = this.s.musicOn ? 0.22 : 0; }
  set(p: Partial<Settings>) { this.s = { ...this.s, ...p }; try { localStorage.setItem(KEY, JSON.stringify(this.s)); } catch { /* */ } this.apply(); if (this.s.musicOn) this.startMusic(); else this.stopMusic(); this.listeners.forEach((l) => l()); }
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
  private saloonNote(freq: number, dur: number, gain: number, when = 0) {
    this.tone(freq * 0.9965, dur, "triangle", gain * 0.65, when);
    this.tone(freq * 1.0038, dur, "triangle", gain * 0.65, when);
    this.tone(freq * 2, Math.min(dur * 0.45, 0.14), "sine", gain * 0.22, when);
  }
  private ok() { return this.s.sfxOn; }
  deal(n = 1) { if (!this.ok()) return; for (let i = 0; i < n; i++) { this.noise(0.06, 0.5, i * 0.09, 2500); this.tone(900, 0.03, "triangle", 0.05, i * 0.09); } }
  chips(n = 3) { if (!this.ok()) return; for (let i = 0; i < n; i++) { const w = i * 0.055 + Math.random() * 0.02; this.tone(2600 + Math.random() * 900, 0.07, "sine", 0.12, w); this.tone(4100 + Math.random() * 600, 0.05, "sine", 0.06, w); this.noise(0.03, 0.2, w, 5000); } }
  knock() { if (!this.ok()) return; for (const w of [0, 0.13]) { this.tone(150, 0.09, "sine", 0.5, w, 70); this.noise(0.04, 0.35, w, 0, 900); } }
  fold() { if (!this.ok()) return; this.noise(0.16, 0.25, 0, 0, 1200); }
  flick() { if (!this.ok()) return; this.noise(0.07, 0.55, 0, 2200); this.noise(0.05, 0.35, 0.05, 3200); this.tone(1200, 0.04, "triangle", 0.06, 0.02); }
  setDown() { if (!this.ok()) return; this.noise(0.09, 0.28, 0, 0, 1400); this.tone(180, 0.06, "sine", 0.12, 0, 90); }
  pop() { if (!this.ok()) return; this.tone(600, 0.08, "sine", 0.2, 0, 1200); }
  yourTurn() { if (!this.ok()) return; this.tone(880, 0.12, "triangle", 0.18); this.tone(1320, 0.16, "triangle", 0.15, 0.1); }
  allIn() { if (!this.ok()) return; for (let i = 0; i < 6; i++) this.tone(90, 0.12, "sine", 0.7, i * 0.07, 50); this.noise(0.5, 0.25, 0.42, 3000); [196, 247, 294, 392].forEach((f, i) => this.tone(f, 0.6, "sawtooth", 0.07, 0.45 + i * 0.02)); }
  win() { if (!this.ok()) return; [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.35, "triangle", 0.16, i * 0.08)); this.chips(5); }
  fanfare() { if (!this.ok()) return; [392, 523, 659, 784, 659, 1047].forEach((f, i) => this.tone(f, 0.3, "square", 0.06, i * 0.11)); }
  bust() { if (!this.ok()) return; [392, 370, 349, 330].forEach((f, i) => this.tone(f, 0.35, "sawtooth", 0.06, i * 0.22, f * 0.97)); }

  /** v1.8 Blinds posted: gentle two-tap "tap … tap" of a white cane on wood/tile (100% procedural, respects SFX on/off). */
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

  /** v1.5 Cascading brass coins / casino chips shower (100% procedural WebAudio). */
  coinCascade(big = false, delay = 0) {
    if (!this.ok()) return;
    const count = big ? 16 : 8;
    const span = big ? 1.85 : 1.05;
    for (let i = 0; i < count; i++) {
      const w = delay + (i / count) * span + Math.random() * 0.06;
      const base = 3100 + Math.random() * 1400;
      this.tone(base, 0.11, "sine", big ? 0.11 : 0.09, w);
      this.tone(base * 1.48, 0.08, "sine", 0.055, w + 0.008);
      this.noise(0.025, 0.14, w, 5800);
    }
  }

  /** v1.5 End-of-hand / pot-win 2-3s old-saloon ragtime piano stinger + cascading coin rattle. */
  saloonWin(big = false) {
    if (!this.ok()) return;
    if (!fuseBoard.get().saloonSfxOn) { this.win(); return; }
    // Jaunty original ragtime stride cadence (~2.2s normal, ~2.8s big pot)
    const bass: [number, number][] = big
      ? [[130.8, 0], [196, 0.26], [146.8, 0.52], [196, 0.78], [130.8, 1.04], [164.8, 1.3], [196, 1.56], [130.8, 1.85]]
      : [[130.8, 0], [196, 0.28], [146.8, 0.56], [196, 0.84], [130.8, 1.15]];
    const lead: [number, number, number][] = big
      ? [[523.3, 0.02, 0.18], [659.3, 0.16, 0.18], [784, 0.3, 0.2], [880, 0.48, 0.18], [784, 0.66, 0.22], [659.3, 0.88, 0.18], [784, 1.06, 0.2], [1046.5, 1.28, 0.35], [987.8, 1.58, 0.18], [1046.5, 1.82, 0.55]]
      : [[523.3, 0.02, 0.18], [659.3, 0.18, 0.18], [784, 0.36, 0.2], [659.3, 0.58, 0.18], [784, 0.76, 0.2], [1046.5, 1.05, 0.48]];
    for (const [f, w] of bass) this.saloonNote(f, 0.24, 0.14, w);
    for (const [f, w, d] of lead) this.saloonNote(f, d, 0.16, w);
    // Final bright chord
    const endAt = big ? 1.85 : 1.12;
    [523.3, 659.3, 784, 1046.5].forEach((f, idx) => this.saloonNote(f, 0.65, 0.1, endAt + idx * 0.015));
    this.coinCascade(big, 0.28);
  }

  /** v1.5 Occasional subtle ~1.8s old-saloon piano deal sting (fires only every 3rd hand so it never drones). */
  saloonDealSting(handNo: number) {
    if (!this.ok() || !fuseBoard.get().saloonSfxOn) return;
    if (handNo <= 0 || handNo % 3 !== 1) return;
    const riff: [number, number, number][] = [
      [196, 0.12, 0.22], [392, 0.24, 0.16], [493.9, 0.38, 0.16], [587.3, 0.52, 0.18],
      [659.3, 0.72, 0.22], [587.3, 0.96, 0.18], [523.3, 1.14, 0.42],
    ];
    for (const [f, w, d] of riff) this.saloonNote(f, d, 0.11, w);
  }

  // Generative "late-night lounge" loop: soft chord pad + walking bass. Original, procedural.
  startMusic() {
    if (this.musicTimer || !this.ac()) return;
    const chords = [[220, 261.6, 329.6, 392], [174.6, 220, 261.6, 329.6], [196, 246.9, 293.7, 349.2], [164.8, 207.7, 246.9, 329.6]];
    const bass = [110, 130.8, 146.8, 164.8, 87.3, 98, 110, 130.8, 98, 123.5, 146.8, 123.5, 82.4, 103.8, 123.5, 103.8];
    const tick = () => {
      if (!this.s.musicOn) return;
      const ch = chords[Math.floor(this.step / 4) % 4];
      if (this.step % 4 === 0) ch.forEach((f) => this.tone(f, 2.1, "sine", 0.05, 0, undefined, this.musicGain!));
      this.tone(bass[this.step % 16] / 2 * 2, 0.4, "triangle", 0.16, 0, undefined, this.musicGain!);
      if (this.step % 2 === 1) this.tone(ch[1 + (this.step % 3)] * 2, 0.18, "sine", 0.025, 0.05, undefined, this.musicGain!);
      this.step++;
    };
    tick(); this.musicTimer = window.setInterval(tick, 560);
  }
  stopMusic() { if (this.musicTimer) { clearInterval(this.musicTimer); this.musicTimer = undefined; } }
}
export const sfx = new Sfx();

// v1.7 Cosy Pub Hearth ambience — 100% procedural Web Audio (gentle fireplace crackle + very soft warm hearth bed).
// No samples, no borrowed audio, zero copyright overlap.
// Independent of the music loop and the SFX switch: it has its own toggle + volume, and is NOT routed through the master gain,
// so muting the soundtrack (or SFX) to play your own music keeps the fire crackling.
// Single-instance: exactly one bed graph can exist at a time; start() is idempotent, so hand resets, route remounts,
// reconnects and tab switches can never stack a second crackle layer.

type HearthSettings = { hearthOn: boolean; hearthVol: number };
const KEY = "pf_hearth_v1";
const DEFAULT: HearthSettings = { hearthOn: true, hearthVol: 0.45 };
const LEVEL = 0.55; // overall trim so 100% is still a cosy background, never loud

function load(): HearthSettings {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) || "{}");
    return {
      hearthOn: typeof p.hearthOn === "boolean" ? p.hearthOn : DEFAULT.hearthOn,
      hearthVol: typeof p.hearthVol === "number" ? Math.max(0, Math.min(1, p.hearthVol)) : DEFAULT.hearthVol,
    };
  } catch { return { ...DEFAULT }; }
}

interface Graph { out: GainNode; nodes: AudioNode[]; sources: AudioScheduledSourceNode[]; timer: number | undefined }

class Hearth {
  s: HearthSettings = load();
  listeners = new Set<() => void>();
  private ctx: AudioContext | null = null;
  private graph: Graph | null = null;
  private unlocked = false;
  private wanted = false;       // a /play or /tv screen asked for ambience
  private hidden = false;
  starts = 0;                   // debug/testing: how many bed graphs have ever been created

  constructor() {
    if (typeof window === "undefined" || typeof document === "undefined") return;
    this.hidden = document.hidden;
    const unlock = () => { this.unlocked = true; this.sync(); };
    window.addEventListener("pointerdown", unlock, { passive: true });
    window.addEventListener("keydown", unlock);
    window.addEventListener("touchend", unlock, { passive: true });
    document.addEventListener("visibilitychange", () => { this.hidden = document.hidden; this.sync(); });
    window.addEventListener("pagehide", () => { this.hidden = true; this.stopBed(); });
    window.addEventListener("pageshow", () => { this.hidden = document.hidden; this.sync(); });
    try { (window as any).__pfHearth = this; } catch { /* */ }
  }

  subscribe(l: () => void) { this.listeners.add(l); return () => { this.listeners.delete(l); }; }
  get running() { return !!this.graph; }
  get graphs() { return this.graph ? 1 : 0; }

  set(p: Partial<HearthSettings>) {
    this.s = { ...this.s, ...p };
    this.s.hearthVol = Math.max(0, Math.min(1, this.s.hearthVol));
    try { localStorage.setItem(KEY, JSON.stringify(this.s)); } catch { /* */ }
    if (this.graph && this.ctx) this.graph.out.gain.setTargetAtTime(this.target(), this.ctx.currentTime, 0.15);
    this.unlocked = true;
    this.sync();
    this.listeners.forEach((l) => l());
  }

  /** Called by the /play and /tv screens on mount; the returned cleanup stops the bed on unmount. */
  attach() { this.wanted = true; this.sync(); return () => { this.wanted = false; this.stopBed(); }; }

  private target() { return this.s.hearthVol * LEVEL; }

  private ac(): AudioContext | null {
    if (this.ctx) return this.ctx;
    try {
      const AC = (window as any).AudioContext || (window as any).webkitAudioContext; if (!AC) return null;
      this.ctx = new AC();
      this.ctx!.addEventListener?.("statechange", () => this.listeners.forEach((l) => l()));
      return this.ctx;
    } catch { return null; }
  }

  private sync() {
    const shouldRun = this.wanted && this.s.hearthOn && !this.hidden;
    if (!shouldRun) { this.stopBed(); return; }
    const c = this.ac(); if (!c) return;
    if (c.state === "suspended") {
      if (!this.unlocked) return; // wait for the first tap / key press (browser autoplay rules)
      c.resume().then(() => this.sync()).catch(() => {});
      return;
    }
    this.startBed(c);
  }

  private startBed(c: AudioContext) {
    if (this.graph) return; // idempotent: never double-layer
    try {
      const out = c.createGain(); out.gain.setValueAtTime(0.0001, c.currentTime); out.connect(c.destination);
      out.gain.setTargetAtTime(Math.max(0.0001, this.target()), c.currentTime, 0.8); // gentle fade-in
      const nodes: AudioNode[] = [out]; const sources: AudioScheduledSourceNode[] = [];

      // --- warm hearth bed: brown noise, low-passed, with a slow breathing swell ---
      const bedBuf = c.createBuffer(1, c.sampleRate * 6, c.sampleRate); const bd = bedBuf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < bd.length; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; bd[i] = last * 3.2; }
      // crossfade the loop seam so the bed never clicks
      const fade = Math.floor(c.sampleRate * 0.25);
      for (let i = 0; i < fade; i++) { const k = i / fade; bd[i] = bd[i] * k + bd[bd.length - fade + i] * (1 - k); }
      const bed = c.createBufferSource(); bed.buffer = bedBuf; bed.loop = true; bed.loopStart = 0; bed.loopEnd = 6 - 0.25;
      const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 260; lp.Q.value = 0.6;
      const hp = c.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 45;
      const bedGain = c.createGain(); bedGain.gain.value = 0.5;
      const lfo = c.createOscillator(); lfo.frequency.value = 0.07; const lfoDepth = c.createGain(); lfoDepth.gain.value = 0.12;
      lfo.connect(lfoDepth).connect(bedGain.gain);
      bed.connect(hp).connect(lp).connect(bedGain).connect(out);
      bed.start(); lfo.start();
      nodes.push(lp, hp, bedGain, lfoDepth); sources.push(bed, lfo);

      // soft warm low glow (very quiet, slightly detuned pair) under the bed
      const glowGain = c.createGain(); glowGain.gain.value = 0.035; glowGain.connect(out); nodes.push(glowGain);
      for (const f of [82.4, 82.9]) { const o = c.createOscillator(); o.type = "sine"; o.frequency.value = f; o.connect(glowGain); o.start(); sources.push(o); }

      const g: Graph = { out, nodes, sources, timer: undefined };
      this.graph = g; this.starts++;

      // --- gentle crackle: sparse band-passed noise pops + the odd soft low "tock" ---
      const pop = () => {
        if (this.graph !== g) return;
        try {
          const t = c.currentTime + 0.01;
          const burst = 1 + Math.floor(Math.random() * 3);
          for (let b = 0; b < burst; b++) {
            const at = t + b * (0.012 + Math.random() * 0.03);
            const dur = 0.012 + Math.random() * 0.035;
            const len = Math.max(1, Math.floor(c.sampleRate * dur)); const buf = c.createBuffer(1, len, c.sampleRate); const d = buf.getChannelData(0);
            for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.2);
            const src = c.createBufferSource(); src.buffer = buf;
            const bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 1400 + Math.random() * 3200; bp.Q.value = 1.2 + Math.random() * 2;
            const gn = c.createGain(); gn.gain.value = 0.18 + Math.random() * 0.32;
            src.connect(bp).connect(gn).connect(out); src.start(at);
            src.onended = () => { try { src.disconnect(); bp.disconnect(); gn.disconnect(); } catch { /* */ } };
          }
          if (Math.random() < 0.12) { // occasional soft log "tock"
            const o = c.createOscillator(); o.type = "sine"; o.frequency.setValueAtTime(180 + Math.random() * 60, t); o.frequency.exponentialRampToValueAtTime(70, t + 0.08);
            const gn = c.createGain(); gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(0.22, t + 0.004); gn.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
            o.connect(gn).connect(out); o.start(t); o.stop(t + 0.11);
            o.onended = () => { try { o.disconnect(); gn.disconnect(); } catch { /* */ } };
          }
        } catch { /* ignore */ }
        g.timer = window.setTimeout(pop, 90 + Math.random() * 420);
      };
      g.timer = window.setTimeout(pop, 300);
      this.listeners.forEach((l) => l());
    } catch { this.graph = null; }
  }

  private stopBed() {
    const g = this.graph; if (!g) return;
    this.graph = null;
    if (g.timer) clearTimeout(g.timer);
    const c = this.ctx;
    try {
      if (c) {
        g.out.gain.cancelScheduledValues(c.currentTime);
        g.out.gain.setTargetAtTime(0.0001, c.currentTime, 0.08);
        const stopAt = c.currentTime + 0.4;
        for (const s of g.sources) { try { s.stop(stopAt); } catch { /* */ } }
        window.setTimeout(() => { try { g.out.disconnect(); for (const n of g.nodes) n.disconnect(); } catch { /* */ } }, 500);
      } else { for (const s of g.sources) { try { s.stop(); } catch { /* */ } } }
    } catch { /* */ }
    this.listeners.forEach((l) => l());
  }
}

export const hearth = new Hearth();

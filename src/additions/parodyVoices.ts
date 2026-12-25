// Perpoker additions (24 Dec 2026, JS47) — "Seventeen!" and "Tired of Winning!" voice lines.
// 100% original parody TTS (edge-tts en-US-AndrewNeural, same recipe as our bingo Ball 17 test). No real person's recording.
// Triggers in Perpoker:
//   Seventeen!        -> the pot is exactly 17 Acid Chips, or the hand number is 17 (once per hand).
//   Tired of Winning! -> YOU win a big pot (20+ big blinds), at most once every 3 hands.
// Anti-spam: >= 45 s between any two parody lines, never two in the same hand, shuffle-bag for the 3 tired lines,
// follows sound on/off + volume, and has its own on/off switch (pf_parody_voices_v1).
import { sfx } from "../audio/sfx";
import type { TableState } from "../lib/types";

const BASE = "/audio/parody/";
const SEVENTEEN = BASE + "seventeen.mp3";
const TIRED = [BASE + "tired_winning_1.mp3", BASE + "tired_winning_2.mp3", BASE + "tired_winning_3.mp3"];
export const PARODY_COOLDOWN_MS = 45000;
const KEY = "pf_parody_voices_v1";

class ParodyVoices {
  on = true;
  unlocked = false;
  lastAt = 0;
  lastHand = -1;
  lastTiredHand = -99;
  bag: string[] = [];
  played: string[] = []; // test hook
  listeners = new Set<() => void>();
  private pool = new Map<string, HTMLAudioElement>();
  private seenSeventeen = new Set<number>();

  constructor() {
    if (typeof window === "undefined") return;
    try { if (localStorage.getItem(KEY) === "0") this.on = false; } catch { /* */ }
    const unlock = () => {
      if (this.unlocked) return;
      this.unlocked = true;
      try { for (const src of [SEVENTEEN, ...TIRED]) { const a = new Audio(src); a.preload = "auto"; this.pool.set(src, a); } } catch { /* */ }
    };
    window.addEventListener("pointerdown", unlock, { passive: true, capture: true });
    window.addEventListener("touchend", unlock, { passive: true, capture: true });
  }
  subscribe(l: () => void) { this.listeners.add(l); return () => { this.listeners.delete(l); }; }
  set(on: boolean) { this.on = on; try { localStorage.setItem(KEY, on ? "1" : "0"); } catch { /* */ } this.listeners.forEach((l) => l()); }

  private drawTired(): string {
    if (!this.bag.length) { this.bag = TIRED.slice(); for (let i = this.bag.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]]; } }
    return this.bag.shift() as string;
  }

  private play(src: string, handNo: number): boolean {
    try {
      if (!this.on || !this.unlocked) return false;
      if (!sfx.s.sfxOn || sfx.s.volume <= 0.001) return false;
      const now = Date.now();
      if (now - this.lastAt < PARODY_COOLDOWN_MS || handNo === this.lastHand) return false;
      const a = this.pool.get(src) || new Audio(src);
      this.pool.set(src, a);
      this.lastAt = now; this.lastHand = handNo;
      a.volume = Math.max(0, Math.min(1, sfx.s.volume));
      try { a.currentTime = 0; } catch { /* */ }
      const p = a.play();
      if (p && typeof p.then === "function") p.then(() => this.played.push(src)).catch(() => { /* blocked */ }); else this.played.push(src);
      return true;
    } catch { return false; }
  }

  /** Call on every table state update. */
  onState(s: TableState) {
    try {
      const live = s.phase !== "waiting" && s.phase !== "showdown";
      if ((s.pot === 17 && live) || s.handNo === 17) {
        if (!this.seenSeventeen.has(s.handNo)) { this.seenSeventeen.add(s.handNo); this.play(SEVENTEEN, s.handNo); }
      }
      if (s.phase === "showdown" && s.summary && s.youSeat >= 0 && this.lastCheckedShowdown !== s.handNo) {
        this.lastCheckedShowdown = s.handNo;
        const mine = s.summary.winners.filter((w) => w.seat === s.youSeat).reduce((n, w) => n + w.amount, 0);
        if (mine >= s.bigBlind * 20 && s.handNo - this.lastTiredHand >= 3) {
          if (this.play(this.drawTired(), s.handNo)) this.lastTiredHand = s.handNo;
        }
      }
    } catch { /* never break the game */ }
  }
  private lastCheckedShowdown = -1;
}

export const parodyVoices = new ParodyVoices();
if (typeof window !== "undefined") (window as any).__parodyVoices = parodyVoices;

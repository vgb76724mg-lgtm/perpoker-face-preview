// Plug-and-play Voice-Lap Trigger Slots.
// Each named slot fires from a server table event. Right now a slot shows a funny speech bubble;
// later, drop real voice files into `voiceFiles` (e.g. "/voices/kim_allin_1.mp3") and they play — zero code rewrite.
// Anti-repeat: per-slot cooldown, max-per-hand, and a shuffle-bag so lines never repeat back-to-back.
import { sfx } from "./sfx";

export const SLOTS = ["onAllIn", "onBigRaise", "onBluffWin", "onBadBeat", "onRoyalOrMonster", "onBustOut"] as const;
export type Slot = typeof SLOTS[number];
export const SLOT_LABEL: Record<Slot, string> = { onAllIn: "All-in", onBigRaise: "Big raise", onBluffWin: "Bluff win", onBadBeat: "Bad beat", onRoyalOrMonster: "Royal / monster hand", onBustOut: "Bust out" };
export const CHARACTERS = ["oldbo", "kim", "macron", "prichard", "karen", "tinfoil", "human"] as const;
export const CHARACTER_LABEL: Record<string, string> = { oldbo: "Old Bo", kim: "Kim", macron: "Macron", prichard: "Prichard", karen: "Karen", tinfoil: "Tinfoil Guy", human: "Human players" };
const KIND_TO_SLOT: Record<string, Slot> = { allin: "onAllIn", bigRaise: "onBigRaise", bluffWin: "onBluffWin", badBeat: "onBadBeat", monster: "onRoyalOrMonster", bustOut: "onBustOut" };

const LINES: Record<string, Partial<Record<Slot, string[]>>> = {
  oldbo: { onAllIn: ["No joke, folks — all in!"], onBigRaise: ["Big raise. Huge. I mean it, man."], onBluffWin: ["I had nothing! Nothing!"], onBadBeat: ["C'mon, man! That river!"], onRoyalOrMonster: ["Look at THAT hand, Jack!"], onBustOut: ["Time for my nap."] },
  kim: { onAllIn: ["Missile launch: ALL IN!"], onBigRaise: ["A glorious, enormous raise!"], onBluffWin: ["Bluff successful. Medal for me."], onBadBeat: ["This dealer will be dealt with."], onRoyalOrMonster: ["Supreme hand of the Supreme Leader!"], onBustOut: ["Retreating to my bunker."] },
  macron: { onAllIn: ["En marche — all in!"], onBigRaise: ["C'est magnifique, a very big raise!"], onBluffWin: ["A charming little bluff, non?"], onBadBeat: ["Oh là là, the river!"], onRoyalOrMonster: ["Magnifique! A masterpiece of a hand!"], onBustOut: ["Back to the fish market…"] },
  prichard: { onAllIn: ["All in, old boy. Toodle-oo."], onBigRaise: ["Shall we raise the stakes, darling?"], onBluffWin: ["Seven-deuce. Jolly good."], onBadBeat: ["How utterly vulgar."], onRoyalOrMonster: ["Rather a strong hand, what?"], onBustOut: ["Fetch the Bentley."] },
  karen: { onAllIn: ["ALL IN and I'm recording this!"], onBigRaise: ["Raise. Get me the manager."], onBluffWin: ["I deserved that pot."], onBadBeat: ["FASCIST river!"], onRoyalOrMonster: ["Finally some respect!"], onBustOut: ["One star. Never again."] },
  tinfoil: { onAllIn: ["All in! They can't trace it!"], onBigRaise: ["The aliens said raise!"], onBluffWin: ["Bluffed the matrix!"], onBadBeat: ["That card was planted!"], onRoyalOrMonster: ["It's all connected — royal flush!"], onBustOut: ["Going off-grid…"] },
  human: { onAllIn: ["All in, baby!"], onBigRaise: ["Big raise on the table!"], onBluffWin: ["Bluff of the century!"], onBadBeat: ["Brutal bad beat!"], onRoyalOrMonster: ["MONSTER HAND!"], onBustOut: ["Busted! Grab a free rebuy."] },
};

/** Drop voice clip URLs here later, e.g. voiceFiles.kim.onAllIn = ["/voices/kim_allin_1.mp3"]. */
export const voiceFiles: Record<string, Partial<Record<Slot, string[]>>> = {};

interface Config { enabled: Record<Slot, boolean>; chars: Record<string, boolean>; cooldownSec: number; maxPerHand: number }
const KEY = "pf_voice_slots_v1";
const DEFAULT: Config = { enabled: Object.fromEntries(SLOTS.map((s) => [s, true])) as Record<Slot, boolean>, chars: Object.fromEntries(CHARACTERS.map((c) => [c, true])), cooldownSec: 8, maxPerHand: 3 };

class VoiceSlots {
  cfg: Config = DEFAULT; last = new Map<string, number>(); lastLine = new Map<string, string>(); handCount = 0; handKey = -1; listeners = new Set<() => void>();
  constructor() { try { const s = JSON.parse(localStorage.getItem(KEY) || "null"); if (s) this.cfg = { ...DEFAULT, ...s, enabled: { ...DEFAULT.enabled, ...s.enabled }, chars: { ...DEFAULT.chars, ...s.chars } }; } catch { /* */ } }
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.cfg)); } catch { /* */ } this.listeners.forEach((l) => l()); }
  subscribe(l: () => void) { this.listeners.add(l); return () => { this.listeners.delete(l); }; }
  setSlot(s: Slot, on: boolean) { this.cfg = { ...this.cfg, enabled: { ...this.cfg.enabled, [s]: on } }; this.save(); }
  setChar(c: string, on: boolean) { this.cfg = { ...this.cfg, chars: { ...this.cfg.chars, [c]: on } }; this.save(); }
  setCooldown(n: number) { this.cfg = { ...this.cfg, cooldownSec: n }; this.save(); }
  setMaxPerHand(n: number) { this.cfg = { ...this.cfg, maxPerHand: n }; this.save(); }
  newHand(handNo: number) { if (handNo !== this.handKey) { this.handKey = handNo; this.handCount = 0; } }
  /** Returns the speech-bubble line (or null if muted / cooling down). */
  trigger(kind: string, character: string, name: string): string | null {
    const slot = KIND_TO_SLOT[kind]; if (!slot) return null;
    const ch = LINES[character] ? character : "human";
    // Gavin: Old Bo only speaks when he loses (bad beat / bust out)
    if (ch === "oldbo" && slot !== "onBadBeat" && slot !== "onBustOut") return null;
    if (!this.cfg.enabled[slot] || !this.cfg.chars[ch]) return null;
    const now = Date.now(); const k = ch + ":" + slot;
    if (now - (this.last.get(k) || 0) < this.cfg.cooldownSec * 1000) return null;
    if (now - (this.last.get("*") || 0) < 2500) return null;
    if (this.handCount >= this.cfg.maxPerHand) return null;
    this.last.set(k, now); this.last.set("*", now); this.handCount++;
    const files = voiceFiles[ch]?.[slot];
    if (files?.length && sfx.s.sfxOn) { try { const a = new Audio(files[Math.floor(Math.random() * files.length)]); a.volume = sfx.s.volume; a.play().catch(() => {}); } catch { /* */ } }
    const pool = LINES[ch][slot] || LINES.human[slot] || [];
    let line = pool[Math.floor(Math.random() * pool.length)] || "";
    if (pool.length > 1 && line === this.lastLine.get(k)) line = pool[(pool.indexOf(line) + 1) % pool.length];
    this.lastLine.set(k, line);
    return ch === "human" ? name + ": " + line : line;
  }
}
export const voiceSlots = new VoiceSlots();

// v1.4b ⚡ Fuse Board Shortcuts — live layout & pace fine-tuning saved to localStorage
export type SeatSpread = "compact" | "roomy" | "wide";
export type SpeedPreset = "relaxed" | "normal" | "fast";

export const PRESET_DEFAULTS: Record<SpeedPreset, { botMs: number; streetMs: number; dealMs: number; tossHoldMs: number }> = {
  relaxed: { botMs: 2600, streetMs: 1800, dealMs: 7500, tossHoldMs: 1700 },
  normal:  { botMs: 1500, streetMs: 1100, dealMs: 5000, tossHoldMs: 1300 },
  fast:    { botMs: 550,  streetMs: 0,    dealMs: 3000, tossHoldMs: 900  },
};

export interface FuseConfig {
  seatSpread: SeatSpread;
  botPaceMs: number | null;     // null = follow speed preset
  tossHoldMs: number;           // 800..3000, default 1700
  streetSweepMs: number | null; // null = follow speed preset
  nextHandMs: number | null;    // null = follow speed preset
  chipTossesOn: boolean;
  bidTickerOn: boolean;
}

export const DEFAULT_FUSE: FuseConfig = {
  seatSpread: "roomy",
  botPaceMs: null,
  tossHoldMs: 1700,
  streetSweepMs: null,
  nextHandMs: null,
  chipTossesOn: true,
  bidTickerOn: true,
};

const KEY = "pf_fuse_board_v1";
const listeners = new Set<() => void>();

function load(): FuseConfig {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULT_FUSE };
    const p = JSON.parse(raw);
    return {
      seatSpread: p.seatSpread === "compact" || p.seatSpread === "roomy" || p.seatSpread === "wide" ? p.seatSpread : "roomy",
      botPaceMs: typeof p.botPaceMs === "number" ? Math.max(500, Math.min(4000, p.botPaceMs)) : null,
      tossHoldMs: typeof p.tossHoldMs === "number" ? Math.max(800, Math.min(3000, p.tossHoldMs)) : 1700,
      streetSweepMs: typeof p.streetSweepMs === "number" ? Math.max(500, Math.min(3000, p.streetSweepMs)) : null,
      nextHandMs: typeof p.nextHandMs === "number" ? Math.max(3000, Math.min(10000, p.nextHandMs)) : null,
      chipTossesOn: typeof p.chipTossesOn === "boolean" ? p.chipTossesOn : true,
      bidTickerOn: typeof p.bidTickerOn === "boolean" ? p.bidTickerOn : true,
    };
  } catch {
    return { ...DEFAULT_FUSE };
  }
}

let state: FuseConfig = typeof window !== "undefined" ? load() : { ...DEFAULT_FUSE };

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* */ }
  listeners.forEach((fn) => fn());
}

export const fuseBoard = {
  get: () => state,
  set(patch: Partial<FuseConfig>) {
    state = { ...state, ...patch };
    save();
  },
  reset() {
    state = { ...DEFAULT_FUSE };
    try { localStorage.removeItem(KEY); } catch { /* */ }
    listeners.forEach((fn) => fn());
  },
  subscribe(fn: () => void) {
    listeners.add(fn);
    return () => { listeners.delete(fn); };
  },
};

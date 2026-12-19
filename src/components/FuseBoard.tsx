import { useEffect, useRef, useState } from "react";
import { fuseBoard, PRESET_DEFAULTS, type FuseConfig, type SeatSpread, type SpeedPreset, type TableTheme } from "../lib/fuseBoard";
import type { RoomMeta } from "../lib/types";

export function useFuseBoard(): FuseConfig {
  const [cfg, setCfg] = useState<FuseConfig>(fuseBoard.get());
  useEffect(() => fuseBoard.subscribe(() => setCfg(fuseBoard.get())), []);
  return cfg;
}

/** Re-applies saved Fuse Board overrides to the server when a host joins/creates a room. */
export function useApplySavedFuse(room: RoomMeta | null, send: (m: Record<string, unknown>) => void) {
  const sent = useRef<string | null>(null);
  useEffect(() => {
    if (!room || !room.isHost || sent.current === room.code) return;
    sent.current = room.code;
    const c = fuseBoard.get();
    const patch: Record<string, unknown> = {};
    if (c.botPaceMs !== null) patch.botDelayMs = c.botPaceMs;
    if (c.streetSweepMs !== null) patch.streetDelayMs = c.streetSweepMs;
    if (c.nextHandMs !== null) patch.dealDelayMs = c.nextHandMs;
    if (c.bidTickerOn === false) patch.bidTickerOn = false;
    if (Object.keys(patch).length > 0) send({ t: "settings", ...patch });
  }, [room, send]);
}

const SPREADS: { id: SeatSpread; label: string }[] = [
  { id: "compact", label: "Compact" },
  { id: "roomy", label: "Roomy" },
  { id: "wide", label: "Extra Wide" },
];

const THEMES: { id: TableTheme; label: string }[] = [
  { id: "pub", label: "🔥 Cosy Pub Hearth" },
  { id: "club", label: "🃏 Classic Dark Club" },
];

export function FuseBoardPanel({
  room, send, canChange = true, compact = false, blindOn, onToggleBlind,
}: {
  room: RoomMeta;
  send: (m: Record<string, unknown>) => void;
  canChange?: boolean;
  compact?: boolean;
  blindOn?: boolean;
  onToggleBlind?: (on: boolean) => void;
}) {
  const cfg = useFuseBoard();
  const preset: SpeedPreset = room.speed || "relaxed";
  const base = PRESET_DEFAULTS[preset];
  const botMs = cfg.botPaceMs ?? room.botDelayMs ?? base.botMs;
  const streetMs = cfg.streetSweepMs ?? room.streetDelayMs ?? base.streetMs;
  const dealMs = cfg.nextHandMs ?? room.dealDelayMs ?? base.dealMs;
  const tickerOn = room.bidTickerOn ?? cfg.bidTickerOn;

  const setTheme = (t: TableTheme) => fuseBoard.set({ theme: t });
  const setSpread = (s: SeatSpread) => fuseBoard.set({ seatSpread: s });
  const setBot = (ms: number) => { fuseBoard.set({ botPaceMs: ms }); if (canChange) send({ t: "settings", botDelayMs: ms }); };
  const setHold = (ms: number) => fuseBoard.set({ tossHoldMs: ms });
  const setStreet = (ms: number) => { fuseBoard.set({ streetSweepMs: ms }); if (canChange) send({ t: "settings", streetDelayMs: ms }); };
  const setDeal = (ms: number) => { fuseBoard.set({ nextHandMs: ms }); if (canChange) send({ t: "settings", dealDelayMs: ms }); };
  const setTosses = (on: boolean) => fuseBoard.set({ chipTossesOn: on });
  const setTicker = (on: boolean) => { fuseBoard.set({ bidTickerOn: on }); if (canChange) send({ t: "settings", bidTickerOn: on }); };
  const setCoach = (on: boolean) => fuseBoard.set({ coachOn: on });
  const setSaloonSfx = (on: boolean) => fuseBoard.set({ saloonSfxOn: on });

  const reset = () => {
    fuseBoard.reset();
    try { localStorage.setItem("pf_speed_v1", "relaxed"); } catch { /* */ }
    if (canChange) send({ t: "settings", speed: "relaxed", botDelayMs: null, streetDelayMs: null, dealDelayMs: null, bidTickerOn: true });
  };

  return (
    <div className={"fuse-board" + (compact ? " compact" : "")} data-testid="fuse-board">
      <div className="fuse-head">
        <span>⚡ Fuse Board Shortcuts</span>
        <button className="preset fuse-reset" data-testid="fuse-reset" onClick={reset}>↺ Reset</button>
      </div>

      <div className="row fuse-spread" data-testid="fuse-theme">
        <span>Theme:</span>
        {THEMES.map((th) => (
          <button key={th.id} className={"preset" + (cfg.theme === th.id ? " on" : "")} data-testid={"theme-" + th.id} onClick={() => setTheme(th.id)}>
            {th.label}
          </button>
        ))}
      </div>

      <div className="row fuse-spread" data-testid="fuse-spread">
        <span>Seat spread:</span>
        {SPREADS.map((sp) => (
          <button key={sp.id} className={"preset" + (cfg.seatSpread === sp.id ? " on" : "")} data-testid={"spread-" + sp.id} onClick={() => setSpread(sp.id)}>
            {sp.label}
          </button>
        ))}
      </div>

      <div className="fuse-dials">
        <label className="row dial fuse-dial">
          <span>House Player turn pace: <b data-testid="val-bot-pace">{(botMs / 1000).toFixed(1)}s</b></span>
          <input type="range" min={500} max={4000} step={100} value={botMs} disabled={!canChange} data-testid="dial-bot-pace" onChange={(e) => setBot(Number(e.target.value))} />
        </label>
        <label className="row dial fuse-dial">
          <span>Chip toss hold: <b data-testid="val-toss-hold">{(cfg.tossHoldMs / 1000).toFixed(1)}s</b></span>
          <input type="range" min={800} max={3000} step={100} value={cfg.tossHoldMs} data-testid="dial-toss-hold" onChange={(e) => setHold(Number(e.target.value))} />
        </label>
        <label className="row dial fuse-dial">
          <span>Street sweep pause: <b data-testid="val-street-sweep">{(streetMs / 1000).toFixed(1)}s</b></span>
          <input type="range" min={500} max={3000} step={100} value={Math.max(500, streetMs)} disabled={!canChange} data-testid="dial-street-sweep" onChange={(e) => setStreet(Number(e.target.value))} />
        </label>
        <label className="row dial fuse-dial">
          <span>Next-hand delay: <b data-testid="val-next-hand">{(dealMs / 1000).toFixed(1)}s</b></span>
          <input type="range" min={3000} max={10000} step={500} value={dealMs} disabled={!canChange} data-testid="dial-next-hand" onChange={(e) => setDeal(Number(e.target.value))} />
        </label>
      </div>

      <div className="fuse-switches">
        <label className="fuse-sw">
          <input type="checkbox" checked={cfg.chipTossesOn} data-testid="fuse-chip-tosses" onChange={(e) => setTosses(e.target.checked)} />
          <span>🪙 Flying Chip Tosses</span>
        </label>
        <label className="fuse-sw">
          <input type="checkbox" checked={tickerOn} disabled={!canChange} data-testid="fuse-bid-ticker" onChange={(e) => setTicker(e.target.checked)} />
          <span>📣 Live Bid Ticker</span>
        </label>
        <label className="fuse-sw">
          <input type="checkbox" checked={cfg.coachOn} data-testid="fuse-coach" onChange={(e) => setCoach(e.target.checked)} />
          <span>💡 Poker Coach Hints</span>
        </label>
        <label className="fuse-sw">
          <input type="checkbox" checked={cfg.blindKitOn !== false} data-testid="fuse-blind-kit" onChange={(e) => fuseBoard.set({ blindKitOn: e.target.checked })} />
          <span>🕶️🦯 Blind Shades &amp; Cane</span>
        </label>
        <label className="fuse-sw">
          <input type="checkbox" checked={cfg.saloonSfxOn} data-testid="fuse-saloon-sfx" onChange={(e) => setSaloonSfx(e.target.checked)} />
          <span>🎹 Saloon Stingers &amp; Coins</span>
        </label>
        {onToggleBlind && (
          <label className="fuse-sw">
            <input type="checkbox" checked={!!blindOn} data-testid="fuse-play-blind" onChange={(e) => onToggleBlind(e.target.checked)} />
            <span>🙈 Deal Blind (next hands)</span>
          </label>
        )}
      </div>
    </div>
  );
}

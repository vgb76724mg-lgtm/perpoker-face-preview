// v1.4b ⚡ Fuse Board Shortcuts panel — instant layout & pace fine-tuning
import { useEffect, useState } from "react";
import type { RoomMeta } from "../lib/types";
import { fuseBoard, PRESET_DEFAULTS, type FuseConfig, type SeatSpread, type SpeedPreset } from "../lib/fuseBoard";
import { saveSpeed } from "./SpeedDial";

export function useFuseBoard(): FuseConfig {
  const [, bump] = useState(0);
  useEffect(() => fuseBoard.subscribe(() => bump((n) => n + 1)), []);
  return fuseBoard.get();
}

/** Host syncs saved Fuse Board pace/ticker overrides once when the room appears. */
export function useApplySavedFuse(room: RoomMeta | null, send: (m: Record<string, unknown>) => void) {
  useEffect(() => {
    if (!room || !room.isHost) return;
    const f = fuseBoard.get();
    const patch: Record<string, unknown> = { t: "settings" };
    let any = false;
    if (f.botPaceMs !== null && f.botPaceMs !== room.botDelayMs) { patch.botDelayMs = f.botPaceMs; any = true; }
    if (f.streetSweepMs !== null && f.streetSweepMs !== room.streetDelayMs) { patch.streetDelayMs = f.streetSweepMs; any = true; }
    if (f.nextHandMs !== null && f.nextHandMs !== room.dealDelayMs) { patch.dealDelayMs = f.nextHandMs; any = true; }
    if (room.bidTickerOn !== undefined && f.bidTickerOn !== room.bidTickerOn) { patch.bidTickerOn = f.bidTickerOn; any = true; }
    if (any) send(patch);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room?.code]);
}

const SPREAD_LABELS: Record<SeatSpread, string> = { compact: "Compact", roomy: "Roomy", wide: "Extra Wide" };

export function FuseBoardPanel({ room, send, canChange = true, compact = false }: { room: RoomMeta; send: (m: Record<string, unknown>) => void; canChange?: boolean; compact?: boolean }) {
  const cfg = useFuseBoard();
  const preset: SpeedPreset = room.speed || "relaxed";
  const base = PRESET_DEFAULTS[preset];

  const botMs = cfg.botPaceMs ?? room.botDelayMs ?? base.botMs;
  const streetMs = cfg.streetSweepMs ?? room.streetDelayMs ?? base.streetMs;
  const dealMs = cfg.nextHandMs ?? room.dealDelayMs ?? base.dealMs;
  const tickerOn = room.bidTickerOn ?? cfg.bidTickerOn;

  const setSpread = (v: SeatSpread) => fuseBoard.set({ seatSpread: v });
  const setBot = (ms: number) => { fuseBoard.set({ botPaceMs: ms }); if (canChange) send({ t: "settings", botDelayMs: ms }); };
  const setHold = (ms: number) => fuseBoard.set({ tossHoldMs: ms });
  const setStreet = (ms: number) => { fuseBoard.set({ streetSweepMs: ms }); if (canChange) send({ t: "settings", streetDelayMs: ms }); };
  const setDeal = (ms: number) => { fuseBoard.set({ nextHandMs: ms }); if (canChange) send({ t: "settings", dealDelayMs: ms }); };
  const setTosses = (on: boolean) => fuseBoard.set({ chipTossesOn: on });
  const setTicker = (on: boolean) => { fuseBoard.set({ bidTickerOn: on }); if (canChange) send({ t: "settings", bidTickerOn: on }); };
  const resetAll = () => {
    fuseBoard.reset();
    saveSpeed("relaxed");
    if (canChange) send({ t: "settings", speed: "relaxed", botDelayMs: null, streetDelayMs: null, dealDelayMs: null, bidTickerOn: true });
  };

  return (
    <div className={"fuse-board" + (compact ? " compact" : "")} data-testid="fuse-board">
      <div className="fuse-head">
        <span>⚡ Fuse Board Shortcuts</span>
        <button className="preset fuse-reset" data-testid="fuse-reset" onClick={resetAll}>🔄 Reset Fuse Board</button>
      </div>

      <div className="row fuse-spread" data-testid="fuse-spread">
        <span>Seat spread:</span>
        {(["compact", "roomy", "wide"] as SeatSpread[]).map((v) => (
          <button key={v} className={"preset" + (cfg.seatSpread === v ? " on" : "")} data-testid={"spread-" + v} aria-pressed={cfg.seatSpread === v} onClick={() => setSpread(v)}>
            {SPREAD_LABELS[v]}
          </button>
        ))}
      </div>

      <div className="fuse-dials">
        <label className="row dial fuse-dial">
          <span>Bot turn pace: <b data-testid="val-bot-pace">{(botMs / 1000).toFixed(1)}s</b></span>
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
      </div>
    </div>
  );
}

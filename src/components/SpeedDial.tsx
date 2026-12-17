// v1.4 Game Speed dial (host): Relaxed (new default) / Normal / Fast. Remembered on this device.
import { useEffect } from "react";
import type { RoomMeta } from "../lib/types";

export type GameSpeed = "relaxed" | "normal" | "fast";
const KEY = "pf_speed";
export const SPEED_LABEL: Record<GameSpeed, string> = { relaxed: "🐢 Relaxed", normal: "🙂 Normal", fast: "⚡ Fast" };
export function savedSpeed(): GameSpeed | null { try { const v = localStorage.getItem(KEY); return v === "relaxed" || v === "normal" || v === "fast" ? v : null; } catch { return null; } }
export function saveSpeed(v: GameSpeed) { try { localStorage.setItem(KEY, v); } catch { /* */ } }

/** Host applies the speed saved on this device once, when the room first appears. */
export function useApplySavedSpeed(room: RoomMeta | null, send: (m: Record<string, unknown>) => void) {
  useEffect(() => {
    if (!room || !room.isHost) return;
    const v = savedSpeed();
    if (v && v !== room.speed) send({ t: "settings", speed: v });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room?.code]);
}

export function SpeedDial({ room, send, canChange = true }: { room: RoomMeta; send: (m: Record<string, unknown>) => void; canChange?: boolean }) {
  const cur = room.speed || "relaxed";
  return (
    <div className="row speed-dial" data-testid="speed-dial"><span>⏱️ Game speed:</span>
      {(["relaxed", "normal", "fast"] as GameSpeed[]).map((v) => <button key={v} className={"preset" + (cur === v ? " on" : "")} data-testid={"speed-" + v} disabled={!canChange} aria-pressed={cur === v}
        onClick={() => { saveSpeed(v); send({ t: "settings", speed: v }); }}>{SPEED_LABEL[v]}</button>)}
      {!canChange && <span className="muted small">(host sets the pace)</span>}
    </div>
  );
}

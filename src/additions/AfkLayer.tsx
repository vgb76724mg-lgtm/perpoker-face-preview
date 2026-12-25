// Perpoker additions (24 Dec 2026, JS47) — AFK shot clock display, "I'm back" after sit-out, and the "Bum Deal" vote.
// Banked 19 Dec 2026: per-turn shot clock (30 s default, adjustable), auto-check/fold, sit-out after 2 missed turns,
// majority vote (2/3 of real players) refunds stakes and redeals. Multiplayer only; hidden in solo.
import { useEffect, useState } from "react";
import type { RoomMeta, TableState } from "../lib/types";

export type AfkRoom = RoomMeta & {
  shotClockSec?: number; shotEndsAt?: number; shotSeat?: number; multiHuman?: boolean; youSittingOut?: boolean;
  bumDeal?: { open: boolean; votes: number; needed: number; youVoted: boolean }; bumNotice?: string | null;
};

export function AfkLayer({ s, room, send, where }: { s: TableState; room: AfkRoom; send: (m: Record<string, unknown>) => void; where: "play" | "tv" | "hand" }) {
  const [now, setNow] = useState(Date.now());
  const ends = room.shotEndsAt || 0;
  useEffect(() => {
    if (!ends) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [ends]);
  const left = ends ? Math.max(0, Math.ceil((ends - now) / 1000)) : null;
  const who = room.shotSeat != null && room.shotSeat >= 0 ? s.seats[room.shotSeat] : null;
  const mine = room.shotSeat === s.youSeat && s.youSeat >= 0;
  const bd = room.bumDeal;
  const seated = s.youSeat >= 0;
  return (
    <div className={"afk-layer afk-" + where} data-testid="afk-layer">
      {left !== null && who && (
        <div className={"shot-clock" + (left <= 10 ? " urgent" : "") + (mine ? " mine" : "")} data-testid="shot-clock" role="timer">
          ⏱️ {mine ? "Your turn" : who.name} · <b>{left}s</b>
        </div>
      )}
      {room.youSittingOut && (
        <button className="sit-in-btn" data-testid="btn-sit-in" onClick={() => send({ t: "sitIn" })}>😴 Sat out (AFK) — ✋ I'm back</button>
      )}
      {bd && bd.open && seated && where !== "tv" && (
        <button className={"bum-deal-btn" + (bd.youVoted ? " voted" : "")} data-testid="btn-bum-deal" aria-pressed={bd.youVoted} onClick={() => send({ t: "bumDealVote" })}>
          🤢 Bum Deal {bd.votes}/{bd.needed}{bd.youVoted ? " ✓" : ""}
        </button>
      )}
      {bd && bd.open && where === "tv" && bd.votes > 0 && (
        <div className="bum-deal-tv" data-testid="bum-deal-tv">🤢 Bum Deal vote {bd.votes}/{bd.needed}</div>
      )}
      {room.bumNotice && <div className="bum-notice" data-testid="bum-notice">{room.bumNotice}</div>}
    </div>
  );
}

/** Host dial for the shot clock length (behind Settings / TV host panel). */
export function ShotClockDial({ room, send }: { room: AfkRoom; send: (m: Record<string, unknown>) => void }) {
  const cur = room.shotClockSec ?? 30;
  return (
    <div className="row" data-testid="shot-clock-dial"><span>⏱️ AFK shot clock:</span>{[0, 15, 30, 45, 60].map((v) => (
      <button key={v} className={"preset" + (cur === v ? " on" : "")} disabled={!room.isHost} data-testid={"shot-" + v} onClick={() => send({ t: "settings", shotClockSec: v })}>{v === 0 ? "Off" : v + "s"}</button>
    ))}</div>
  );
}

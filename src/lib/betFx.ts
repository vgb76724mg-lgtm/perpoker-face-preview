// v1.4 — detect bids from consecutive table snapshots (client side). Uses only public info: bets, last actions, pot. Never touches hole cards.
import type { TableState } from "./types";

export type BetKind = "sb" | "bb" | "call" | "bet" | "raise" | "allin";
export interface BetEvent { id: number; seat: number; name: string; botKey?: string; amount: number; kind: BetKind; streetBet: number; pot: number }
export interface StreetSweep { id: number; seat: number; amount: number }

let seq = 1;

function kindOf(last: string | null, seat: number, s: TableState): BetKind {
  const a = (last || "").toUpperCase();
  if (a.startsWith("ALL-IN")) return "allin";
  if (a.startsWith("SB")) return "sb";
  if (a.startsWith("BB")) return "bb";
  if (a.startsWith("RAISE")) return "raise";
  if (a.startsWith("BET")) return "bet";
  if (a.startsWith("CALL")) return "call";
  return seat === s.bbSeat ? "bb" : seat === s.sbSeat ? "sb" : "call";
}

/** Chips newly pushed in by any seat between two snapshots of the same hand. */
export function detectBets(prev: TableState | null, next: TableState): BetEvent[] {
  const out: BetEvent[] = [];
  const newHand = !prev || prev.handNo !== next.handNo;
  if (next.phase === "waiting") return out;
  next.seats.forEach((p, i) => {
    if (!p || p.bet <= 0) return;
    const o = newHand ? null : prev!.seats[i];
    const before = o && o.name === p.name ? o.bet : 0;
    const added = p.bet - before;
    if (added <= 0) return;
    // ignore reconnect snapshots where nothing actually changed
    if (!newHand && o && o.lastAction === p.lastAction && prev!.pot === next.pot) return;
    out.push({ id: seq++, seat: i, name: p.name, botKey: p.botKey, amount: added, kind: kindOf(p.lastAction, i, next), streetBet: p.bet, pot: next.pot });
  });
  return out;
}

/** Street bets that were swept into the pot (street completed / showdown). */
export function detectSweeps(prev: TableState | null, next: TableState): StreetSweep[] {
  if (!prev || prev.handNo !== next.handNo) return [];
  const out: StreetSweep[] = [];
  prev.seats.forEach((o, i) => {
    if (!o || o.bet <= 0) return;
    const p = next.seats[i];
    if (!p || p.bet === 0) out.push({ id: seq++, seat: i, amount: o.bet });
  });
  return out;
}

export function betLabel(e: { kind: BetKind; amount: number }): string {
  const n = e.amount.toLocaleString();
  switch (e.kind) {
    case "sb": return "SB " + n;
    case "bb": return "BB " + n;
    case "allin": return "ALL-IN " + n;
    default: return "+" + n + " " + e.kind.toUpperCase();
  }
}

export function tickerText(e: BetEvent): string {
  const n = e.amount.toLocaleString();
  const verb = e.kind === "sb" ? "posted small blind " + n : e.kind === "bb" ? "posted big blind " + n : e.kind === "allin" ? "went ALL-IN " + n
    : e.kind === "call" ? "called +" + n : e.kind === "bet" ? "bet +" + n : "raised +" + n;
  return "🪙 " + e.name + " " + verb + " · Pot " + e.pot.toLocaleString();
}

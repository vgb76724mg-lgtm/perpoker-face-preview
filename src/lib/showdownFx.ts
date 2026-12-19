// Showdown spotlight helpers (Gavin 19 Dec 2026): which seats won, which exact 5 cards make the
// winning hand(s), and the crisp "🏆 X wins — Hand" callout text. Shared by /play, /tv and /hand.
import type { TableState } from "./types";

export interface ShowdownFx {
  active: boolean;            // table is at the end of a hand
  winners: Set<number>;       // winning seat indexes
  split: boolean;             // 2+ winners
  best: Set<string>;          // exact cards forming the winning hand(s) (only at a real showdown)
  hasBest: boolean;           // true when we know the winning 5 (showdown with reveals)
  amounts: Map<number, number>;
}

export function showdownFx(s: TableState): ShowdownFx {
  const active = s.phase === "showdown" && !!s.summary;
  const winners = new Set<number>();
  const amounts = new Map<number, number>();
  const best = new Set<string>();
  if (active && s.summary) {
    for (const w of s.summary.winners) { winners.add(w.seat); amounts.set(w.seat, (amounts.get(w.seat) || 0) + w.amount); }
    if (s.summary.showdown) for (const rv of s.summary.revealed) if (winners.has(rv.seat)) for (const c of rv.best || []) best.add(c);
  }
  return { active, winners, split: winners.size > 1, best, hasBest: best.size > 0, amounts };
}

/** "Two Pair, Kings and Tens" -> "Two Pair (Kings & Tens)"; "Flush, Ace High" -> "Flush (Ace High)". */
export function prettyHandName(name?: string): string {
  if (!name) return "";
  const i = name.indexOf(", ");
  if (i < 0) return name;
  return name.slice(0, i) + " (" + name.slice(i + 2).replace(/ and /g, " & ") + ")";
}

function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] || "";
  return names.slice(0, -1).join(", ") + " & " + names[names.length - 1];
}

/** Banner lines, one per pot-winning hand: "🏆 Old Bo wins +450 — Two Pair (Kings & Tens)". */
export function winnerCallouts(s: TableState, heroSeat = -1): string[] {
  const sm = s.summary;
  if (!sm) return [];
  const you = (seat: number, name: string) => (heroSeat >= 0 && seat === heroSeat ? "You" : name);
  if (sm.winners.length === 0) return [];
  if (sm.winners.length === 1) {
    const w = sm.winners[0];
    const who = you(w.seat, w.name);
    return ["🏆 " + who + (who === "You" ? " win" : " wins") + " +" + w.amount.toLocaleString() + (w.handName ? " — " + prettyHandName(w.handName) : "")];
  }
  // Split pot / side pots: group winners that share the same hand name.
  const groups = new Map<string, typeof sm.winners>();
  for (const w of sm.winners) { const k = w.handName || ""; const g = groups.get(k) || []; g.push(w); groups.set(k, g); }
  const lines: string[] = [];
  for (const [hand, g] of groups) {
    const names = joinNames(g.map((w) => you(w.seat, w.name)));
    const same = g.every((w) => w.amount === g[0].amount);
    const amt = same ? "+" + g[0].amount.toLocaleString() + " each" : g.map((w) => you(w.seat, w.name) + " +" + w.amount.toLocaleString()).join(", ");
    lines.push("🏆 " + names + " split the pot " + amt + (hand ? " — " + prettyHandName(hand) : ""));
  }
  return lines;
}

/** Seat pill text: "🏆 WINNER +450" or "🏆 SPLIT +225". */
export function winnerPill(fx: ShowdownFx, seat: number): string {
  const amt = fx.amounts.get(seat);
  return "🏆 " + (fx.split ? "SPLIT" : "WINNER") + (amt ? " +" + amt.toLocaleString() : "");
}

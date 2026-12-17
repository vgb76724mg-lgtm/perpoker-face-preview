import type { TableState } from "./types";
/** Clean shareable hand recap (no follow asks, just the hand + the free-play link). */
export function recapText(s: TableState): string {
  const sm = s.summary; if (!sm) return "";
  const lines = ["🃏 Perpoker Face — Hand #" + sm.handNo];
  if (sm.board.length) lines.push("Board: " + sm.board.map(pretty).join(" "));
  for (const r of sm.revealed) lines.push(r.name + ": " + r.hole.map(pretty).join(" ") + " — " + r.handName);
  for (const w of sm.winners) lines.push("🏆 " + w.name + " won " + w.amount.toLocaleString() + " Acid Chips" + (w.handName ? " with " + w.handName : ""));
  lines.push("Free play-money Acid Chips Texas Hold'em vs the High Rollers (no real money): " + location.origin + "/play");
  return lines.join("\n");
}
function pretty(c: string) { return (c[0] === "T" ? "10" : c[0]) + ({ s: "♠", h: "♥", d: "♦", c: "♣" } as Record<string, string>)[c[1]]; }
export async function shareRecap(s: TableState): Promise<string> {
  const text = recapText(s);
  try { if ((navigator as any).share) { await (navigator as any).share({ text }); return "Shared!"; } } catch { /* fall back */ }
  try { await navigator.clipboard.writeText(text); return "Recap copied!"; } catch { return text; }
}

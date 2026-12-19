// v1.8 action pills — one crisp, colour-coded label per player action (blinds, check, call, bet, raise, all in, fold).
export type PillKind = "sb" | "bb" | "check" | "call" | "bet" | "raise" | "allin" | "fold" | "other";
export interface ActionPill { kind: PillKind; label: string; amount: number | null }

export function actionPill(lastAction: string | null | undefined): ActionPill | null {
  if (!lastAction) return null;
  const raw = lastAction.trim();
  const [word, ...rest] = raw.split(/\s+/);
  const amtRaw = rest.join("").replace(/,/g, "");
  const amount = amtRaw && /^\d+$/.test(amtRaw) ? Number(amtRaw) : null;
  const amt = amount !== null ? " " + amount.toLocaleString("en-GB") : "";
  const w = word.replace(/!+$/, "").toUpperCase();
  if (w === "ALL-IN" || w === "ALLIN" || w === "ALL") return { kind: "allin", label: "ALL IN" + amt, amount };
  if (w === "SB") return { kind: "sb", label: "SB" + amt, amount };
  if (w === "BB") return { kind: "bb", label: "BB" + amt, amount };
  if (w === "CHECK") return { kind: "check", label: "CHECK", amount: null };
  if (w === "CALL") return { kind: "call", label: "CALL" + amt, amount };
  if (w === "BET") return { kind: "bet", label: "BET" + amt, amount };
  if (w === "RAISE") return { kind: "raise", label: "RAISE" + amt, amount };
  if (w === "FOLD") return { kind: "fold", label: "FOLD", amount: null };
  return { kind: "other", label: raw.toUpperCase(), amount };
}

/** Seats wearing the blinds "sunglasses + white cane" kit: SB/BB while the hand is being played. */
export function blindKitSeats(s: { phase: string; sbSeat: number; bbSeat: number; seats?: ({ isBlind?: boolean; folded?: boolean; inHand?: boolean } | null)[] }): number[] {
  if (s.phase === "waiting" || s.phase === "showdown") return [];
  const out = new Set<number>([s.sbSeat, s.bbSeat].filter((i) => i >= 0));
  // v1.8c: seats PLAYING BLIND (face-down blind hand) wear the kit too — cleared the instant they look, fold, or the hand ends.
  (s.seats || []).forEach((p, i) => { if (p && p.isBlind && !p.folded && p.inHand !== false) out.add(i); });
  return [...out];
}

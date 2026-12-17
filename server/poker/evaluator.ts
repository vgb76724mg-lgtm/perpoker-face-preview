// Perpoker Face — 7-card Texas Hold'em hand evaluator (original code).
// Cards are 2-char strings: rank (23456789TJQKA) + suit (s h d c), e.g. "As", "Td".
export type Card = string;
export const RANKS = "23456789TJQKA";
export const SUITS = "shdc";

export const CATEGORY_NAMES = [
  "High Card", "One Pair", "Two Pair", "Three of a Kind", "Straight",
  "Flush", "Full House", "Four of a Kind", "Straight Flush", "Royal Flush",
] as const;

const RANK_WORD: Record<number, string> = { 2: "Two", 3: "Three", 4: "Four", 5: "Five", 6: "Six", 7: "Seven", 8: "Eight", 9: "Nine", 10: "Ten", 11: "Jack", 12: "Queen", 13: "King", 14: "Ace" };
const RANK_PLURAL: Record<number, string> = { 2: "Twos", 3: "Threes", 4: "Fours", 5: "Fives", 6: "Sixes", 7: "Sevens", 8: "Eights", 9: "Nines", 10: "Tens", 11: "Jacks", 12: "Queens", 13: "Kings", 14: "Aces" };

export function rankOf(c: Card): number { return RANKS.indexOf(c[0]) + 2; }
export function suitOf(c: Card): string { return c[1]; }

export interface HandResult {
  score: number;        // higher = better; exact & deterministic, ties compare equal
  category: number;     // 0 = High Card ... 9 = Royal Flush
  categoryName: string;
  name: string;         // human readable, e.g. "Full House, Kings full of Tens"
  best: Card[];         // the best 5 cards
}

function encode(category: number, kickers: number[]): number {
  let s = category;
  for (let i = 0; i < 5; i++) s = s * 15 + (kickers[i] ?? 0);
  return s;
}

/** Evaluate exactly 5 cards. */
export function evaluate5(cards: Card[]): { score: number; category: number; kick: number[] } {
  const ranks = cards.map(rankOf).sort((a, b) => b - a);
  const flush = cards.every((c) => c[1] === cards[0][1]);
  const uniq = [...new Set(ranks)];
  let straightHigh = 0;
  if (uniq.length === 5) {
    if (ranks[0] - ranks[4] === 4) straightHigh = ranks[0];
    else if (ranks[0] === 14 && ranks[1] === 5 && ranks[4] === 2) straightHigh = 5; // A-2-3-4-5 wheel
  }
  const counts = new Map<number, number>();
  for (const r of ranks) counts.set(r, (counts.get(r) || 0) + 1);
  // groups sorted by count desc then rank desc
  const groups = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  const gr = groups.map((g) => g[0]);
  let category: number; let kick: number[];
  if (straightHigh && flush) { category = straightHigh === 14 ? 9 : 8; kick = [straightHigh]; }
  else if (groups[0][1] === 4) { category = 7; kick = gr; }
  else if (groups[0][1] === 3 && groups[1][1] === 2) { category = 6; kick = gr; }
  else if (flush) { category = 5; kick = ranks; }
  else if (straightHigh) { category = 4; kick = [straightHigh]; }
  else if (groups[0][1] === 3) { category = 3; kick = gr; }
  else if (groups[0][1] === 2 && groups[1][1] === 2) { category = 2; kick = gr; }
  else if (groups[0][1] === 2) { category = 1; kick = gr; }
  else { category = 0; kick = ranks; }
  return { score: encode(category, kick), category, kick };
}

function nameFor(category: number, kick: number[]): string {
  switch (category) {
    case 9: return "Royal Flush";
    case 8: return "Straight Flush, " + RANK_WORD[kick[0]] + " High";
    case 7: return "Four of a Kind, " + RANK_PLURAL[kick[0]];
    case 6: return "Full House, " + RANK_PLURAL[kick[0]] + " full of " + RANK_PLURAL[kick[1]];
    case 5: return "Flush, " + RANK_WORD[kick[0]] + " High";
    case 4: return "Straight, " + RANK_WORD[kick[0]] + " High";
    case 3: return "Three of a Kind, " + RANK_PLURAL[kick[0]];
    case 2: return "Two Pair, " + RANK_PLURAL[kick[0]] + " and " + RANK_PLURAL[kick[1]];
    case 1: return "Pair of " + RANK_PLURAL[kick[0]];
    default: return RANK_WORD[kick[0]] + " High";
  }
}

/** Best 5-card hand out of 5, 6 or 7 cards. */
export function evaluate(cards: Card[]): HandResult {
  if (cards.length < 5 || cards.length > 7) throw new Error("evaluate needs 5-7 cards");
  let best: { score: number; category: number; kick: number[] } | null = null;
  let bestCards: Card[] = [];
  const n = cards.length;
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) for (let c = b + 1; c < n; c++) for (let d = c + 1; d < n; d++) for (let e = d + 1; e < n; e++) {
    const five = [cards[a], cards[b], cards[c], cards[d], cards[e]];
    const r = evaluate5(five);
    if (!best || r.score > best.score) { best = r; bestCards = five; }
  }
  const b = best!;
  return { score: b.score, category: b.category, categoryName: CATEGORY_NAMES[b.category], name: nameFor(b.category, b.kick), best: bestCards };
}

/** Quick hint for 2-6 cards (e.g. pre-flop "Pocket Kings", flop "Two Pair"). */
export function handHint(hole: Card[], board: Card[]): string {
  if (hole.length < 2) return "";
  const all = [...hole, ...board];
  if (all.length >= 5) return evaluate(all).name;
  const [r1, r2] = hole.map(rankOf).sort((a, b) => b - a);
  if (r1 === r2) return "Pocket " + RANK_PLURAL[r1];
  return RANK_WORD[r1] + "-" + RANK_WORD[r2] + (hole[0][1] === hole[1][1] ? " suited" : "");
}

export function freshDeck(): Card[] {
  const d: Card[] = [];
  for (const s of SUITS) for (const r of RANKS) d.push(r + s);
  return d;
}

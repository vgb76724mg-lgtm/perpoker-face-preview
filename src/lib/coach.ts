// v1.5 Optional 💡 Poker Coach Hints — 100% private client-side helper, zero leaks to other clients.
import type { Card, Legal, TableState } from "./types";

export interface CoachTip {
  badge: string;
  text: string;
  tone: "strong" | "draw" | "caution" | "blind";
}

const RANK_VAL: Record<string, number> = { "2": 2, "3": 3, "4": 4, "5": 5, "6": 6, "7": 7, "8": 8, "9": 9, T: 10, J: 11, Q: 12, K: 13, A: 14 };
function rankOf(c: Card) { return RANK_VAL[c[0]] || 0; }

function detectPostflop(hole: Card[], board: Card[]) {
  const all = [...hole, ...board];
  const counts = new Map<number, number>();
  for (const c of all) { const r = rankOf(c); counts.set(r, (counts.get(r) || 0) + 1); }
  const groups = [...counts.values()].sort((a, b) => b - a);
  const suits = new Map<string, number>();
  for (const c of all) suits.set(c[1], (suits.get(c[1]) || 0) + 1);
  const maxSuit = Math.max(...suits.values());

  // Check straight
  const uniq = [...new Set(all.map(rankOf))];
  if (uniq.includes(14)) uniq.push(1);
  uniq.sort((a, b) => a - b);
  let maxRun = 1, cur = 1;
  for (let i = 1; i < uniq.length; i++) {
    if (uniq[i] === uniq[i - 1] + 1) { cur++; if (cur > maxRun) maxRun = cur; }
    else cur = 1;
  }

  const madeFlush = maxSuit >= 5;
  const madeStraight = maxRun >= 5;
  const flushDraw = !madeFlush && board.length < 5 && ["s", "h", "d", "c"].some((s) => all.filter((c) => c[1] === s).length === 4 && hole.some((c) => c[1] === s));
  const straightDraw = !madeStraight && board.length < 5 && maxRun === 4;

  // Determine rough made strength
  let category = 0; // 0=high, 1=pair, 2=twoPair, 3=trips, 4=straight, 5=flush, 6=boat, 7=quads
  if (groups[0] >= 4) category = 7;
  else if (groups[0] === 3 && groups[1] >= 2) category = 6;
  else if (madeFlush) category = 5;
  else if (madeStraight) category = 4;
  else if (groups[0] === 3) category = 3;
  else if (groups[0] === 2 && groups[1] === 2) category = 2;
  else if (groups[0] === 2) category = 1;

  const bRanks = board.map(rankOf);
  const hRanks = hole.map(rankOf);
  const maxBoard = Math.max(...bRanks);
  const pocketOverpair = hRanks[0] === hRanks[1] && hRanks[0] > maxBoard;
  const hitTopPair = hRanks.some((r) => r === maxBoard && bRanks.includes(r));
  const boardOnlyPair = category === 1 && !hRanks.some((r) => bRanks.includes(r)) && hRanks[0] !== hRanks[1];

  return { category, pocketOverpair, hitTopPair, boardOnlyPair, flushDraw, straightDraw };
}

export function computeCoachTip(opts: {
  hole: Card[];
  board: Card[];
  legal: Legal | null;
  hint: string;
  isBlind: boolean;
  bigBlind: number;
}): CoachTip | null {
  const { hole, board, legal, hint, isBlind, bigBlind } = opts;
  if (hole.length < 2) return null;

  // Cheeky blind advice when playing face-down
  if (isBlind) {
    if (!legal) return { badge: "🙈 Blind", text: "Playing blind! Tap your cards anytime if you want a cheeky peek.", tone: "blind" };
    if (legal.canCheck) return { badge: "🙈 Blind", text: "Free check while blind — see the next card without peeking!", tone: "blind" };
    if (legal.toCall <= bigBlind * 2) return { badge: "🙈 Blind", text: `Cheap call (${legal.toCall.toLocaleString()}) to keep the mystery alive — or tap 👀 Peek!`, tone: "blind" };
    return { badge: "🙈 Blind", text: `Big bet (${legal.toCall.toLocaleString()}) facing you — bold call blind, or tap 👀 Peek first!`, tone: "blind" };
  }

  const toCall = legal?.toCall ?? 0;
  const pot = legal?.pot ?? 0;
  const potOdds = toCall > 0 ? toCall / (pot + toCall) : 0;

  // Pre-flop advice
  if (board.length === 0) {
    const [r1, r2] = hole.map(rankOf).sort((a, b) => b - a);
    const suited = hole[0][1] === hole[1][1];
    const gap = r1 - r2;
    const label = hint || "your hand";
    if ((r1 === r2 && r1 >= 11) || (r1 === 14 && r2 === 13)) {
      return { badge: "🔥 Monster", text: `${label} is a top starter — raise to build the pot!`, tone: "strong" };
    }
    if ((r1 === r2 && r1 >= 7) || (r1 === 14 && r2 >= 11) || (r1 === 13 && r2 === 12)) {
      return { badge: "💪 Strong", text: `${label} plays great — confident raise or call.`, tone: "strong" };
    }
    if (r1 === r2 || (suited && gap <= 2 && r2 >= 5) || (r1 === 14 && suited)) {
      if (legal && toCall > bigBlind * 4) return { badge: "🤔 Pricey", text: `${label} is speculative — steep raise (${toCall.toLocaleString()}), ok to fold.`, tone: "caution" };
      return { badge: "🎯 Speculative", text: `${label} can hit big — good for a cheap call to see a flop.`, tone: "draw" };
    }
    if (legal?.canCheck) return { badge: "👀 Free Flop", text: "Weak starter, but checking is free — take a peek at the flop!", tone: "caution" };
    return { badge: "🛡️ Caution", text: "Weak starter — save your Acid Chips and fold to big bets.", tone: "caution" };
  }

  // Post-flop advice
  const pf = detectPostflop(hole, board);
  const label = hint || "your hand";

  if (pf.category >= 3) {
    return { badge: "🔥 Big Hand", text: `${label}! Bet or raise for value to get paid.`, tone: "strong" };
  }
  if (pf.category === 2) {
    return { badge: "💪 Two Pair", text: `${label} is strong here — value bet or call confidently.`, tone: "strong" };
  }
  if (pf.pocketOverpair || pf.hitTopPair) {
    if (legal && potOdds > 0.38) return { badge: "⚖️ Top Pair", text: `${label} — solid pair, though that's a hefty bet (${Math.round(potOdds * 100)}% pot odds).`, tone: "draw" };
    return { badge: "💪 Top Pair", text: `${label} — strong pair, worth a value bet or call.`, tone: "strong" };
  }
  if (pf.flushDraw || pf.straightDraw) {
    const drawName = pf.flushDraw && pf.straightDraw ? "Flush + Straight draw" : pf.flushDraw ? "Flush draw" : "Straight draw";
    if (!legal || legal.canCheck) return { badge: "🌊 Draw", text: `${drawName}! Free card if you check, or cheeky semi-bluff bet.`, tone: "draw" };
    if (potOdds <= 0.3) return { badge: "🌊 Good Odds", text: `${drawName} with friendly pot odds (${Math.round(potOdds * 100)}%) — nice call!`, tone: "draw" };
    return { badge: "⚠️ Steep Draw", text: `${drawName}, but ${toCall.toLocaleString()} is pricey (${Math.round(potOdds * 100)}% odds) — careful!`, tone: "caution" };
  }
  if (pf.category === 1 && !pf.boardOnlyPair) {
    if (legal?.canCheck) return { badge: "👍 Medium Pair", text: `${label} — nice spot to check and keep the pot small.`, tone: "draw" };
    if (potOdds <= 0.25) return { badge: "👍 Medium Pair", text: `${label} — cheap enough (${toCall.toLocaleString()}) to call and see.`, tone: "draw" };
    return { badge: "🛡️ Caution", text: `${label} is a bit light against a big bet — consider folding.`, tone: "caution" };
  }
  if (legal?.canCheck) return { badge: "👀 Free Card", text: "Missed this board — take the free check!", tone: "caution" };
  return { badge: "🛡️ Easy Fold", text: "Nothing connected yet — fine to fold and wait for a better spot.", tone: "caution" };
}

export function getCoachTip(s: TableState): CoachTip | null {
  if (s.youSeat < 0 || s.phase === "waiting" || s.phase === "showdown") return null;
  const me = s.seats[s.youSeat];
  if (!me || !me.inHand || me.folded || me.hole.length < 2) return null;
  return computeCoachTip({
    hole: me.hole,
    board: s.board,
    legal: s.legal,
    hint: s.hint,
    isBlind: !!me.isBlind,
    bigBlind: s.bigBlind,
  });
}

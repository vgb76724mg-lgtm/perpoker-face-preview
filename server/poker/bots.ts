// Perpoker Face — High Rollers AI bots (v1.5 sharper pub-night personalities, original lines).
import { Card, evaluate, freshDeck, rankOf } from "./evaluator.js";
import { ActionType, PokerTable } from "./engine.js";
import { PUB_REGULARS } from "./pubBots.js";

export type BotStyle = "lagBluffer" | "tagComplainer" | "trapper" | "disciplined" | "splashy" | "wildcard";
export type LineKind = "raise" | "allin" | "fold" | "call" | "check" | "win" | "lose" | "bust" | "blind";

export interface Personality {
  key: string; name: string; avatar: string; color: string; tagline: string; style: BotStyle;
  loose: number;   // + plays more hands (equity fudge)
  aggr: number;    // chance to raise a strong hand
  bluff: number;   // chance to bluff
  sizing: [number, number]; // raise size as a fraction of the pot (min..max)
  chaos: number;   // randomness
  lines: Record<LineKind, string[]>;
}

export const HIGH_ROLLERS: Personality[] = [
  { key: "oldbo", name: "Old Bo", avatar: "👴", color: "#8d6e63", tagline: "Loose-aggressive bluffer", style: "lagBluffer",
    loose: 0.14, aggr: 0.62, bluff: 0.28, sizing: [0.5, 1.15], chaos: 0.22,
    lines: {
      raise: ["Come on, man! Raise!", "Here's the deal, folks… I raise.", "Cheeky raise, Jack!"],
      allin: ["All of it! Every last chip, Jack!", "Malarkey! I'm all in!"],
      fold: ["I'll fold… wait, what game is this?", "Not today, pal."],
      call: ["I'll call, I'll call.", "Sure, why not."],
      check: ["Check. Is it lunchtime?", "Trust the flop."],
      win: ["Look at that! Still got it!", "Ice cream for everyone!"],
      lose: ["Who dealt that?!", "That's not what my notes said."],
      bust: ["Somebody fetch my nap blanket."],
      blind: ["Don't even need to look, Jack!", "Playing blind — feel the vibes!"],
    } },
  { key: "karen", name: "Karen", avatar: "💁‍♀️", color: "#ad1457", tagline: "Tight-aggressive complainer", style: "tagComplainer",
    loose: -0.1, aggr: 0.72, bluff: 0.06, sizing: [0.65, 1.1], chaos: 0.06,
    lines: {
      raise: ["Excuse me! I'm raising, obviously.", "Finally, real cards! Raise.", "That's how you bet properly!"],
      allin: ["ALL IN! Don't you dare suck out on me!", "All in — I'm calling the manager if I lose!"],
      fold: ["Excuse me?! Raising MY bet?! Fine, fold.", "I want to speak to the dealer! Fold.", "Ugh, unplayable rubbish."],
      call: ["I'll call, but I'm watching you.", "Calling — and stop smirking!"],
      check: ["Check. Do try to keep up.", "Checking. Honestly, this table…"],
      win: ["About time! Completely deserved.", "See? Standards matter!"],
      lose: ["UNBELIEVABLE! I want a word with the pub landlord!", "Rigged! Absolutely rigged!"],
      bust: ["I'm leaving a one-star review!"],
      blind: ["Playing blind — still better than this lot!", "Don't even need to look!"],
    } },
  { key: "kim", name: "Kim", avatar: "🚀", color: "#c62828", tagline: "Calculating trapper", style: "trapper",
    loose: 0.03, aggr: 0.78, bluff: 0.18, sizing: [0.75, 1.5], chaos: 0.1,
    lines: {
      raise: ["Supreme raise!", "Springing the trap — raise!", "Launching chips over your stack!"],
      allin: ["TOTAL ALL-IN! Prepare yourselves!", "Big red button: pressed."],
      fold: ["A strategic retreat. Temporary.", "This fold never happened."],
      call: ["I call your little bet… for now.", "Call. Walk right into it."],
      check: ["Check… enjoy the calm.", "Checking. Watch the river."],
      win: ["A historic victory for the people!", "Just as planned!"],
      lose: ["Unacceptable! Recount!", "The cards have been sanctioned!"],
      bust: ["Sending my chips to re-education."],
      blind: ["Supreme instinct requires no peeking!", "Don't even need to look!"],
    } },
  { key: "macron", name: "Macron", avatar: "🐟", color: "#1565c0", tagline: "Smooth & disciplined", style: "disciplined",
    loose: -0.02, aggr: 0.56, bluff: 0.16, sizing: [0.55, 0.9], chaos: 0.08,
    lines: {
      raise: ["C'est magnifique, I raise.", "A balanced raise, pour la France!"],
      allin: ["En marche — all in!", "All in, mes amis. Vive la table!"],
      fold: ["A very disciplined fold, mes amis.", "Je me retire. Patience wins."],
      call: ["I call, naturellement.", "Call. How charming."],
      check: ["Check, s'il vous plaît.", "Let us see the next card calmly."],
      win: ["Magnifique! The pot comes to Paris!", "Merci, merci — pure class!"],
      lose: ["Oh là là! The river betrayed me!", "Sacré river!"],
      bust: ["Back to the fish market, mes amis."],
      blind: ["Playing blind, avec panache!", "Don't even need to look, mes amis!"],
    } },
  { key: "prichard", name: "Prichard", avatar: "🎩", color: "#5e35b1", tagline: "Splashy high-roller", style: "splashy",
    loose: 0.12, aggr: 0.65, bluff: 0.28, sizing: [0.65, 1.25], chaos: 0.14,
    lines: {
      raise: ["Let's build a proper pot, old chap!", "Shall we make this interesting? Raise!"],
      allin: ["Terribly sorry — I'm all in!", "Splash the pot! All in, darling."],
      fold: ["I'll let you have that one. Generous of me.", "Fold. Darling, it's only chips."],
      call: ["I'll call — love a good sweat!", "Call. Chasing glory, cheers!"],
      check: ["Check, dear boy.", "Waiting for the magic card."],
      win: ["Was I bluffing? We'll never know.", "Splendid. Absolutely splendid."],
      lose: ["How frightfully vulgar.", "Well played. Grr."],
      bust: ["Fetch the Bentley, I'm off."],
      blind: ["Blind as a bat and twice as bold!", "Don't even need to look, old chap!"],
    } },
  { key: "tinfoil", name: "Tinfoil Guy", avatar: "🛸", color: "#546e7a", tagline: "Unpredictable wildcard", style: "wildcard",
    loose: 0.15, aggr: 0.55, bluff: 0.34, sizing: [0.35, 2.4], chaos: 0.42,
    lines: {
      raise: ["The lizards told me to raise.", "Raise! The deck is a hologram!"],
      allin: ["ALL IN! They can't track chips!", "Wake up, sheeple — all in!"],
      fold: ["Fold. That card's got a microchip.", "I'm folding before the satellites see."],
      call: ["Call. Do your own research.", "I'll call. Coincidence? No."],
      check: ["Check. The 5G is listening.", "Anon checks dark."],
      win: ["Told you! It's all connected!", "The truth wins again!"],
      lose: ["Rigged by Big Deck!", "That river was a psy-op!"],
      bust: ["Going off-grid. Back soon."],
      blind: ["Can't read my mind if I don't look!", "Don't even need to look — vibes only!"],
    } },
];
export { PUB_REGULARS };
export const PERSONALITY = Object.fromEntries([...HIGH_ROLLERS, ...PUB_REGULARS].map((p) => [p.key, p])) as Record<string, Personality>;

export type PreflopTier = "premium" | "strong" | "suitedConnector" | "pocketPair" | "playable" | "weak";

export function preflopTier(hole: Card[]): PreflopTier {
  if (hole.length < 2) return "weak";
  const [r1, r2] = hole.map(rankOf).sort((a, b) => b - a);
  const suited = hole[0][1] === hole[1][1];
  const gap = r1 - r2;
  if ((r1 === r2 && r1 >= 11) || (r1 === 14 && r2 === 13)) return "premium"; // JJ+, AK
  if ((r1 === r2 && r1 >= 8) || (r1 === 14 && r2 >= 11) || (r1 === 13 && r2 === 12 && suited)) return "strong";
  if (r1 === r2) return "pocketPair";
  if (suited && gap <= 2 && r2 >= 5) return "suitedConnector";
  if ((r1 === 14 && suited) || (r1 >= 12 && r2 >= 10) || (suited && r1 >= 11 && r2 >= 9)) return "playable";
  return "weak";
}

export interface PostflopProfile {
  category: number; // 0..8
  topPairOrBetter: boolean;
  flushDraw: boolean;
  straightDraw: boolean;
}

export function postflopProfile(hole: Card[], board: Card[]): PostflopProfile {
  const all = [...hole, ...board];
  if (all.length < 5) return { category: 0, topPairOrBetter: false, flushDraw: false, straightDraw: false };
  const res = evaluate(all);
  const bRanks = board.map(rankOf);
  const hRanks = hole.map(rankOf);
  const maxBoard = Math.max(...bRanks);
  const pocketOverpair = hRanks[0] === hRanks[1] && hRanks[0] > maxBoard;
  const hitTopPair = hRanks.some((r) => r === maxBoard && bRanks.includes(r));
  const topPairOrBetter = res.category >= 2 || pocketOverpair || (res.category === 1 && hitTopPair);

  // Flush draw: 4 of a suit with at least 1 hole card (and not already a flush)
  let flushDraw = false;
  if (board.length < 5 && res.category < 5) {
    for (const s of ["s", "h", "d", "c"]) {
      const total = all.filter((c) => c[1] === s).length;
      const inHole = hole.filter((c) => c[1] === s).length;
      if (total === 4 && inHole >= 1) { flushDraw = true; break; }
    }
  }

  // Open-ended straight draw: 4 consecutive distinct ranks (and not already a straight)
  let straightDraw = false;
  if (board.length < 5 && res.category < 4) {
    const uniq = [...new Set(all.map(rankOf))];
    if (uniq.includes(14)) uniq.push(1);
    uniq.sort((a, b) => a - b);
    let run = 1;
    for (let i = 1; i < uniq.length; i++) {
      if (uniq[i] === uniq[i - 1] + 1) { run++; if (run >= 4) { straightDraw = true; break; } }
      else run = 1;
    }
  }

  return { category: res.category, topPairOrBetter, flushDraw, straightDraw };
}

/** Monte Carlo equity vs N random opponent hands. */
export function estimateEquity(hole: Card[], board: Card[], opponents: number, sims = 180, rand: () => number = Math.random): number {
  if (opponents <= 0) return 1;
  const used = new Set([...hole, ...board]);
  const rest = freshDeck().filter((c) => !used.has(c));
  let score = 0;
  for (let s = 0; s < sims; s++) {
    const d = rest.slice();
    const need = 5 - board.length + opponents * 2;
    for (let i = 0; i < need; i++) { const j = i + Math.floor(rand() * (d.length - i)); [d[i], d[j]] = [d[j], d[i]]; }
    let k = 0;
    const b = board.concat(d.slice(k, k + 5 - board.length)); k += 5 - board.length;
    const mine = evaluate(hole.concat(b)).score;
    let ties = 0, beaten = false;
    for (let o = 0; o < opponents; o++) {
      const sc = evaluate([d[k], d[k + 1]].concat(b)).score; k += 2;
      if (sc > mine) { beaten = true; break; }
      if (sc === mine) ties++;
    }
    if (!beaten) score += 1 / (ties + 1);
  }
  return score / sims;
}

export interface BotDecision { type: ActionType; amount?: number; line?: string; lineKind?: LineKind }

export function pickLine(pers: Personality, kind: LineKind, rand = Math.random): string {
  const arr = pers.lines[kind] || pers.lines.check;
  return arr[Math.floor(rand() * arr.length)];
}

export function decide(table: PokerTable, seat: number, rand: () => number = Math.random): BotDecision {
  const p = table.seats[seat]!;
  const pers = PERSONALITY[p.botKey || "oldbo"] || HIGH_ROLLERS[0];
  const L = table.legal(seat);
  const opps = table.seats.filter((o, i) => o && i !== seat && o.inHand && !o.folded).length;
  const pot = L.pot;
  const potOdds = L.toCall / (pot + L.toCall || 1);
  const sizeTo = (mult: number) => {
    const raiseBy = Math.max(table.bigBlind, Math.round((pot + L.toCall) * mult / table.bigBlind) * table.bigBlind);
    return Math.max(L.minRaiseTo, Math.min(L.maxRaiseTo, L.currentBet + raiseBy));
  };
  const randSize = () => pers.sizing[0] + rand() * (pers.sizing[1] - pers.sizing[0]);
  const out = (type: ActionType, amount?: number, overrideLine?: LineKind): BotDecision => {
    const kind: LineKind = overrideLine ?? (type === "raise" ? (amount && amount >= L.maxRaiseTo ? "allin" : "raise") : type);
    return { type: (type === "raise" && amount && amount >= L.maxRaiseTo) ? "allin" : type, amount, lineKind: kind };
  };

  // v1.5 cheeky blind pre-flop play: bot genuinely hasn't looked at its cards!
  if (p.isBlind && table.board.length === 0) {
    if (L.canCheck) {
      if (L.canRaise && rand() < 0.25 + pers.bluff * 0.4) return out("raise", sizeTo(0.6), "blind");
      return out("check", undefined, "blind");
    }
    if (L.toCall <= table.bigBlind * 3) {
      if (L.canRaise && rand() < 0.18 + pers.bluff * 0.3) return out("raise", sizeTo(0.65), "blind");
      return out("call", undefined, "blind");
    }
    return rand() < 0.35 + pers.loose ? out("call", undefined, "blind") : out("fold");
  }

  let eq = estimateEquity(p.hole, table.board, opps, table.board.length === 0 ? 140 : 180, rand);
  const preflop = table.board.length === 0;
  const tier = preflop ? preflopTier(p.hole) : null;
  const prof = preflop ? null : postflopProfile(p.hole, table.board);

  // Personality-specific pre-flop adjustments
  if (preflop && tier) {
    if (tier === "premium") eq += 0.08;
    else if (tier === "strong") eq += 0.04;
    else if (tier === "pocketPair") eq += 0.03;
    // Karen folds weak hands strictly & plays strong pairs hard
    if (pers.style === "tagComplainer") {
      if (tier === "weak") return L.canCheck ? out("check") : out("fold");
      if (tier === "premium" || tier === "strong") eq += 0.05;
    }
    // Macron folds weak trash, loves suited connectors
    if (pers.style === "disciplined") {
      if (tier === "weak" && L.toCall > table.bigBlind) return out("fold");
      if (tier === "suitedConnector") eq += 0.07;
    }
    // Prichard loves splashing with playable/suited hands
    if (pers.style === "splashy" && (tier === "suitedConnector" || tier === "pocketPair" || tier === "playable")) eq += 0.06;
  }

  // Personality-specific post-flop adjustments
  if (!preflop && prof) {
    const hasDraw = prof.flushDraw || prof.straightDraw;
    // Kim: calculating trapper — slow-plays big hands on flop/turn, fires big on the river!
    if (pers.style === "trapper") {
      if ((table.phase === "flop" || table.phase === "turn") && prof.category >= 2) {
        if (rand() < 0.58) return L.canCheck ? out("check") : (L.toCall <= pot * 0.8 ? out("call") : out("raise", sizeTo(1.1)));
      }
      if (table.phase === "river" && prof.category >= 2 && L.canRaise) {
        return rand() < 0.35 && prof.category >= 3 ? out("allin") : out("raise", sizeTo(1.0 + rand() * 0.5));
      }
    }
    // Prichard: splashy high-roller — chases draws & builds big pots
    if (pers.style === "splashy" && hasDraw) {
      eq += 0.14;
      if (L.canRaise && rand() < 0.38) return out("raise", sizeTo(0.85));
    }
    // Karen: bets strong pairs & top pair+ hard
    if (pers.style === "tagComplainer" && prof.topPairOrBetter && L.canRaise && rand() < 0.72) {
      return out("raise", sizeTo(0.75 + rand() * 0.35));
    }
    // Old Bo: loose-aggressive cheeky bluffer
    if (pers.style === "lagBluffer" && L.canRaise && L.canCheck && rand() < 0.32) {
      return out("raise", sizeTo(0.65 + rand() * 0.45));
    }
    // General draw awareness for all bots
    if (hasDraw && !L.canCheck && potOdds <= 0.34) eq += 0.08;
  }

  // Pub Table House Bots: position awareness (late position / button plays a touch looser, early folds more).
  let posAdj = 0;
  if (pers.key.startsWith("pub_")) {
    const n = table.seats.length;
    const live = table.seats.map((o, i) => (o && o.inHand ? i : -1)).filter((i) => i >= 0);
    const order: number[] = [];
    for (let k = 1; k <= n; k++) { const i = (table.dealer + k) % n; if (live.includes(i)) order.push(i); }
    const idx = order.indexOf(seat);
    if (idx >= 0 && order.length > 1) posAdj = (idx / (order.length - 1) - 0.5) * 0.12; // -0.06 early .. +0.06 on the button
    if (preflop && tier === "weak" && posAdj < 0 && !L.canCheck && L.toCall > table.bigBlind && pers.loose < 0.1) return out("fold");
  }
  const adj = eq + pers.loose * 0.45 + posAdj + (rand() - 0.5) * pers.chaos * 0.3;
  const fair = 1 / (opps + 1);
  const strength = adj / fair;
  const shortStack = p.stack <= table.bigBlind * 6;

  if (L.canRaise) {
    const jam = (eq > 0.65 && rand() < 0.18 + pers.aggr * 0.22) || (shortStack && strength > 1.55);
    if (jam) return out("allin");
    if (strength > (L.canCheck ? 1.4 : 1.75) && eq > 0.32 && rand() < pers.aggr) return out("raise", sizeTo(randSize()));
    if (rand() < pers.bluff * (L.canCheck ? 0.5 : 0.22) && L.toCall <= pot * 0.65) return out("raise", sizeTo(randSize()));
  }
  if (L.canCheck) return out("check");
  const bigCommit = L.toCall > (p.stack + p.bet) * 0.35;
  const need = potOdds + 0.06 - pers.loose * 0.55 + (bigCommit ? 0.12 : 0);
  const cheap = L.toCall <= table.bigBlind && preflop && rand() < 0.35 + pers.loose;
  if (adj >= need || cheap) return out("call");
  return out("fold");
}

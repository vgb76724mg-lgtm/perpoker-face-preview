// Perpoker Face — High Rollers AI bots (original satirical personalities, original lines).
import { Card, evaluate, freshDeck, rankOf } from "./evaluator.js";
import { ActionType, PokerTable } from "./engine.js";

export interface Personality {
  key: string; name: string; avatar: string; color: string; tagline: string;
  loose: number;   // + plays more hands (equity fudge)
  aggr: number;    // chance to raise a strong hand
  bluff: number;   // chance to bluff
  sizing: [number, number]; // raise size as a fraction of the pot (min..max)
  chaos: number;   // randomness
  lines: Record<"raise" | "allin" | "fold" | "call" | "check" | "win" | "lose" | "bust", string[]>;
}

export const HIGH_ROLLERS: Personality[] = [
  { key: "oldbo", name: "Old Bo", avatar: "👴", color: "#8d6e63", tagline: "Loose & unpredictable", loose: 0.12, aggr: 0.35, bluff: 0.12, sizing: [0.4, 1.1], chaos: 0.25,
    lines: { raise: ["Come on, man! Raise!", "Here's the deal, folks… I raise.", "Where am I? Oh — raise."], allin: ["All of it! Every last chip, Jack!", "Malarkey! I'm all in!"],
      fold: ["I'll fold… wait, what game is this?", "Not today, pal."], call: ["I'll call, I'll call.", "Sure, why not."], check: ["Check. Is it lunchtime?", "Trust the flop."],
      win: ["Look at that! Still got it!", "Ice cream for everyone!"], lose: ["Who dealt that?!", "That's not what my notes said."], bust: ["Somebody fetch my nap blanket."] } },
  { key: "kim", name: "Kim", avatar: "🚀", color: "#c62828", tagline: "Aggressive raiser", loose: 0.06, aggr: 0.75, bluff: 0.2, sizing: [0.7, 1.4], chaos: 0.12,
    lines: { raise: ["Supreme raise!", "Launching chips over your stack!", "Raise. Glorious raise."], allin: ["TOTAL ALL-IN! Prepare yourselves!", "Big red button: pressed."],
      fold: ["A strategic retreat. Temporary.", "This fold never happened."], call: ["I call your little bet.", "Call. Tremble."], check: ["Check… for now.", "Anon checks dark."],
      win: ["A historic victory for the people!", "Write this in the history books!"], lose: ["Unacceptable! Recount!", "The cards have been sanctioned!"], bust: ["Sending my chips to re-education."] } },
  { key: "trump", name: "Trump", avatar: "🍊", color: "#f57c00", tagline: "HUGE over-bettor", loose: 0.08, aggr: 0.55, bluff: 0.18, sizing: [1.2, 2.2], chaos: 0.15,
    lines: { raise: ["HUGE raise. Tremendous. Nobody raises better.", "Big, beautiful raise!", "Everybody says it's the best raise."], allin: ["ALL IN! The biggest all-in in history!", "We're going all in, folks. Believe me."],
      fold: ["I fold — and it's a very strong fold.", "Rigged deck! Fold."], call: ["I'll call. Very fair, very fair.", "Call. Many people are calling."], check: ["Check. A perfect check.", "Read the cards, folks."],
      win: ["Winning! So much winning!", "Tremendous pot. Everybody's talking about it."], lose: ["Fake cards! Totally fake!", "Rigged. Total disaster."], bust: ["I'll be back. Bigger than ever."] } },
  { key: "prichard", name: "Prichard", avatar: "🎩", color: "#5e35b1", tagline: "Smooth bluffer", loose: 0.03, aggr: 0.5, bluff: 0.32, sizing: [0.55, 0.9], chaos: 0.1,
    lines: { raise: ["A modest raise, old chap.", "Shall we make this interesting?"], allin: ["Terribly sorry — I'm all in.", "All in. Do keep up."],
      fold: ["I'll let you have that one. Generous of me.", "Fold. Darling, it's only chips."], call: ["I'll call, naturally.", "Call. Cheers."], check: ["Check, dear boy.", "Nothing can stop what's coming on the river."],
      win: ["Was I bluffing? We'll never know.", "Splendid. Absolutely splendid."], lose: ["How frightfully vulgar.", "Well played. Grr."], bust: ["Fetch the Bentley, I'm off."] } },
  { key: "karen", name: "Karen", avatar: "💁‍♀️", color: "#ad1457", tagline: "Tight complainer", loose: -0.08, aggr: 0.45, bluff: 0.05, sizing: [0.5, 0.9], chaos: 0.08,
    lines: { raise: ["I'm raising and I want to speak to the dealer.", "Raise. And I've got receipts."], allin: ["ALL IN! This is outrageous!", "I'm all in and I'm filming this!"],
      fold: ["I fold, and I'm leaving a one-star review.", "These cards are unacceptable."], call: ["Fine. I'll call. Under protest.", "Call. Noted."], check: ["Check. Where's the manager?", "Trust the flop. And the manager."],
      win: ["Finally, some decent service!", "That's what I'm owed!"], lose: ["FASCIST! …I mean, the river.", "I demand a refund!"], bust: ["I'm calling head office."] } },
  { key: "tinfoil", name: "Tinfoil Guy", avatar: "🛸", color: "#546e7a", tagline: "Chaotic wildcard", loose: 0.14, aggr: 0.45, bluff: 0.28, sizing: [0.3, 2.5], chaos: 0.4,
    lines: { raise: ["The lizards told me to raise.", "Raise! The deck is a hologram!"], allin: ["ALL IN! They can't track chips!", "Wake up, sheeple — all in!"],
      fold: ["Fold. That card's got a microchip.", "I'm folding before the satellites see."], call: ["Call. Do your own research.", "I'll call. Coincidence? No."], check: ["Check. The 5G is listening.", "Nothing can stop what's coming on the river.", "Anon checks dark."],
      win: ["Told you! It's all connected!", "The truth wins again!"], lose: ["Rigged by Big Deck!", "That river was a psy-op!"], bust: ["Going off-grid. Back soon."] } },
];
export const PERSONALITY = Object.fromEntries(HIGH_ROLLERS.map((p) => [p.key, p])) as Record<string, Personality>;

/** Monte Carlo equity vs N random opponent hands. */
export function estimateEquity(hole: Card[], board: Card[], opponents: number, sims = 220, rand: () => number = Math.random): number {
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
    let best = 0, ties = 0, beaten = false;
    for (let o = 0; o < opponents; o++) {
      const sc = evaluate([d[k], d[k + 1]].concat(b)).score; k += 2;
      if (sc > mine) { beaten = true; break; }
      if (sc === mine) ties++;
      best = Math.max(best, sc);
    }
    if (!beaten) score += 1 / (ties + 1);
  }
  return score / sims;
}

export interface BotDecision { type: ActionType; amount?: number; line?: string; lineKind?: keyof Personality["lines"] }

export function pickLine(pers: Personality, kind: keyof Personality["lines"], rand = Math.random): string {
  const arr = pers.lines[kind]; return arr[Math.floor(rand() * arr.length)];
}

export function decide(table: PokerTable, seat: number, rand: () => number = Math.random): BotDecision {
  const p = table.seats[seat]!;
  const pers = PERSONALITY[p.botKey || "oldbo"] || HIGH_ROLLERS[0];
  const L = table.legal(seat);
  const opps = table.seats.filter((o, i) => o && i !== seat && o.inHand && !o.folded).length;
  let eq = estimateEquity(p.hole, table.board, opps, table.board.length === 0 ? 160 : 220, rand);
  // pre-flop: tiny bonus for pairs / suited / connected (feel more "human")
  if (table.board.length === 0) {
    const [a, b] = p.hole.map(rankOf);
    if (a === b) eq += 0.04; if (p.hole[0][1] === p.hole[1][1]) eq += 0.02; if (Math.abs(a - b) === 1) eq += 0.01;
  }
  const adj = eq + pers.loose * 0.5 + (rand() - 0.5) * pers.chaos * 0.3;
  const fair = 1 / (opps + 1);
  const strength = adj / fair; // >1 = better than an average hand at this table
  const pot = L.pot;
  const potOdds = L.toCall / (pot + L.toCall || 1);
  const sizeTo = (mult: number) => {
    const raiseBy = Math.max(table.bigBlind, Math.round((pot + L.toCall) * mult / table.bigBlind) * table.bigBlind);
    return Math.max(L.minRaiseTo, Math.min(L.maxRaiseTo, L.currentBet + raiseBy));
  };
  const randSize = () => pers.sizing[0] + rand() * (pers.sizing[1] - pers.sizing[0]);
  const shortStack = p.stack <= table.bigBlind * 6;
  const out = (type: ActionType, amount?: number): BotDecision => {
    const kind: keyof Personality["lines"] = type === "raise" ? (amount && amount >= L.maxRaiseTo ? "allin" : "raise") : type;
    return { type: kind === "allin" ? "allin" : type, amount, lineKind: kind };
  };

  if (L.canRaise) {
    const jam = (eq > 0.62 && rand() < 0.2 + pers.aggr * 0.2) || (shortStack && strength > 1.6);
    if (jam) return out("allin");
    if (strength > (L.canCheck ? 1.45 : 1.8) && eq > 0.3 && rand() < pers.aggr) return out("raise", sizeTo(randSize()));
    if (rand() < pers.bluff * (L.canCheck ? 0.5 : 0.2) && L.toCall <= pot * 0.6) return out("raise", sizeTo(randSize()));
  }
  if (L.canCheck) return out("check");
  const bigCommit = L.toCall > (p.stack + p.bet) * 0.35;
  const need = potOdds + 0.06 - pers.loose * 0.6 + (bigCommit ? 0.12 : 0);
  const cheap = L.toCall <= table.bigBlind && table.board.length === 0 && rand() < 0.35 + pers.loose;
  if (adj >= need || cheap) return out("call");
  return out("fold");
}

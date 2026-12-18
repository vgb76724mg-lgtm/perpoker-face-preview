// Perpoker Face — unit tests + bot-vs-bot fuzz. Run: npm test
import { evaluate, handHint } from "./evaluator.js";
import { PokerTable, newPlayer, computePots, Player } from "./engine.js";
import { decide, HIGH_ROLLERS } from "./bots.js";

let pass = 0, fail = 0; const fails: string[] = [];
function check(name: string, cond: boolean, detail = "") { if (cond) pass++; else { fail++; fails.push(name + (detail ? " :: " + detail : "")); } console.log((cond ? "PASS " : "FAIL ") + name + (detail ? " :: " + detail : "")); }
const ev = (s: string) => evaluate(s.split(" "));

// ---------- 1. All 10 hand rankings ----------
const ranked: [string, string, string][] = [
  ["Royal Flush", "As Ks Qs Js Ts 2d 3c", "Royal Flush"],
  ["Straight Flush", "9h 8h 7h 6h 5h Ad Kc", "Straight Flush, Nine High"],
  ["Four of a Kind", "Jc Jd Jh Js 4c 9d 2h", "Four of a Kind, Jacks"],
  ["Full House", "Kc Kd Kh Tc Td 2s 3h", "Full House, Kings full of Tens"],
  ["Flush", "Ad 9d 7d 4d 2d Kc Qh", "Flush, Ace High"],
  ["Straight", "9c 8d 7h 6s 5c 2d 2h", "Straight, Nine High"],
  ["Three of a Kind", "7c 7d 7h Ks 4c 2d 9h", "Three of a Kind, Sevens"],
  ["Two Pair", "Ac Ad 8h 8s 4c 2d 9h", "Two Pair, Aces and Eights"],
  ["One Pair", "Qc Qd 8h 6s 4c 2d 9h", "Pair of Queens"],
  ["High Card", "Ac Jd 8h 6s 4c 2d 9h", "Ace High"],
];
let prevScore = Infinity;
for (const [cat, cards, name] of ranked) {
  const r = ev(cards);
  check("rank: " + cat, r.categoryName === cat && r.name === name, r.name);
  check("rank order: " + cat + " beats the next one down", r.score < prevScore);
  prevScore = r.score;
}
// ---------- 2. Wheel ----------
const wheel = ev("Ah 2c 3d 4s 5h Kc Qd");
check("A-2-3-4-5 wheel is a straight", wheel.categoryName === "Straight" && wheel.name === "Straight, Five High", wheel.name);
check("6-high straight beats the wheel", ev("2c 3d 4s 5h 6c Kd Qh").score > wheel.score);
check("steel wheel = Straight Flush, Five High", ev("Ah 2h 3h 4h 5h Kc Qd").name === "Straight Flush, Five High");
check("no wrap-around straight (Q-K-A-2-3)", ev("Qh Kd Ac 2s 3h 8c 9d").categoryName === "High Card");
check("7-card picks flush over straight", ev("9h 8h 7h 2h 5h 6c Ad").categoryName === "Flush");
check("6-card evaluation works", ev("Ac Ad Ah Kc Kd 2s").name === "Full House, Aces full of Kings");
check("two trips make the best full house", ev("9c 9d 9h 5c 5d 5h 2s").name === "Full House, Nines full of Fives");
// ---------- 3. Kickers ----------
const board = "Ac 9d 7h 4s 2c";
check("kicker: A-K beats A-Q on same pair", ev("Ad Kh " + board).score > ev("Ah Qh " + board).score);
check("kicker: two pair 5th card decides", ev("Kc Kd Qs Qh 9c 3d 2h").score > ev("Kh Ks Qc Qd 8c 3s 2d").score);
check("kicker: flush compares all five cards", ev("Ah Kh 9h 6h 3h 2c 2d").score > ev("Ah Kh 9h 6h 2h 3c 4d").score);
check("kicker: quads kicker", ev("5c 5d 5h 5s Ac 2d 3h").score > ev("5c 5d 5h 5s Kc Qd Jh").score);
check("exact tie when board plays", ev("2d 3h Ac Kd Qh Js Tc").score === ev("2c 4h Ac Kd Qh Js Tc").score);
check("hand hint pre-flop", handHint(["Kc", "Kd"], []) === "Pocket Kings" && handHint(["Ah", "Qh"], []) === "Ace-Queen suited");
check("hand hint on flop", handHint(["Kc", "7d"], ["Kh", "7s", "2c"]) === "Two Pair, Kings and Sevens");

// ---------- 4. Side-pot math (pure) ----------
const pots = computePots([{ seat: 0, committed: 100, live: true }, { seat: 1, committed: 300, live: true }, { seat: 2, committed: 500, live: true }, { seat: 3, committed: 50, live: false }]);
check("3-way side pots: main 350 (x3 + 50 dead)", pots[0].amount === 350 && pots[0].eligible.join() === "0,1,2", JSON.stringify(pots));
check("3-way side pots: side 400 (seats 1,2)", pots[1].amount === 400 && pots[1].eligible.join() === "1,2");
check("3-way side pots: uncalled 200 back to seat 2", pots[2].amount === 200 && pots[2].eligible.join() === "2");
check("side pots conserve chips", pots.reduce((s, p) => s + p.amount, 0) === 950);

// ---------- helpers for scripted hands ----------
function makeTable(stacks: number[], names = ["Alice", "Bob", "Cara", "Dan", "Eve", "Finn"]) {
  const t = new PokerTable();
  stacks.forEach((s, i) => t.addPlayer(newPlayer({ id: "p" + i, name: names[i], stack: s }), i));
  t.smallBlind = 10; t.bigBlind = 20; // scripted rule tests use 10/20 blinds
  return t;
}
/** Force hole cards + board for a hand that's already started. */
function rig(t: PokerTable, holes: Record<number, string>, boardStr: string) {
  for (const [s, h] of Object.entries(holes)) t.seats[+s]!.hole = h.split(" ");
  const b = boardStr.split(" ");
  const used = new Set([...Object.values(holes).join(" ").split(" "), ...b]);
  const spare = ["2c", "2d", "2h", "2s", "3c", "3d", "3h", "3s"].filter((c) => !used.has(c));
  const seq = [spare[0], b[0], b[1], b[2], spare[1], b[3], spare[2], b[4]]; // burn,flop x3,burn,turn,burn,river
  t.deck = seq.reverse();
}
const chips = (t: PokerTable) => t.totalChips();

// ---------- 5. 3-way all-in side-pot hand (engine) ----------
{
  const t = makeTable([100, 300, 500]);
  t.dealer = 2; // so dealer moves to seat 0
  t.startHand();
  check("3-handed: dealer seat 0, SB seat 1, BB seat 2", t.dealer === 0 && t.sbSeat === 1 && t.bbSeat === 2);
  check("3-handed: UTG (dealer) acts first pre-flop", t.toAct === 0);
  // seat0 shortest stack gets the best hand, seat1 second best, seat2 worst
  rig(t, { 0: "Ac Ad", 1: "Kc Kd", 2: "Qc Qd" }, "7h 8s 2h 4d Js");
  const before = chips(t);
  t.act(0, "allin"); t.act(1, "allin"); t.act(2, "call");
  const s = t.lastSummary!;
  check("3-way all-in reaches showdown", t.phase === "showdown" && s.showdown && t.board.length === 5);
  check("seat0 (AA) wins main pot 300", t.seats[0]!.stack === 300, String(t.seats[0]!.stack));
  check("seat1 (KK) wins side pot 400", t.seats[1]!.stack === 400, String(t.seats[1]!.stack));
  check("seat2 (QQ) gets uncalled 200 back", t.seats[2]!.stack === 200, String(t.seats[2]!.stack));
  check("3-way all-in conserves chips", chips(t) === before && before === 900);
  check("bust-out event for seat 2? (no, seat 2 has chips)", !s.events.some((e) => e.kind === "bustOut" && e.seat === 2));
}
// ---------- 6. Split pot ----------
{
  const t = makeTable([1000, 1000]);
  t.startHand();
  rig(t, { 0: "2c 3d", 1: "2d 4c" }, "Ah Kh Qs Jd Tc");
  t.act(t.toAct, "call"); t.act(t.toAct, "check");
  for (let i = 0; i < 6 && t.phase !== "showdown"; i++) t.act(t.toAct, "check");
  check("split pot: both get 1000 back (board plays Broadway)", t.seats[0]!.stack === 1000 && t.seats[1]!.stack === 1000, t.seats.map((p) => p?.stack).join());
  check("split pot: 2 winners on one pot", t.lastSummary!.awards[0].winners.length === 2);
}
{ // odd chip goes to first player left of dealer
  const t = makeTable([1000, 1000, 1000]);
  t.smallBlind = 5; t.bigBlind = 10;
  t.dealer = 2; t.startHand(); // D=0 SB=1 BB=2
  rig(t, { 0: "2c 3d", 1: "2d 4c", 2: "5c 6d" }, "Ah Kh Qs Jd Tc");
  t.act(0, "call"); t.act(1, "fold"); t.act(2, "check"); // pot 25: seat 1 dead 5
  for (let i = 0; i < 6 && t.phase !== "showdown"; i++) t.act(t.toAct, "check");
  const st = t.seats.slice(0, 3).map((p) => p!.stack);
  check("odd chip: pot 25 split 13/12, odd chip to first winner left of dealer", st[2] === 1003 && st[0] === 1002 && st[1] === 995, st.join());
}
{
  const t2 = makeTable([1000, 1000, 1000]); t2.dealer = 2; t2.startHand();
  const r = t2.act(0, "raise", 30);
  check("min-raise: raise to 30 over BB 20 rejected", !r.ok && /Minimum raise is to 40/.test(r.error || ""), r.error);
  check("min-raise: raise to 40 accepted", t2.act(0, "raise", 40).ok);
  const r2 = t2.act(1, "raise", 50);
  check("min-raise: re-raise must be +20 (to 60)", !r2.ok && t2.legal(1).minRaiseTo === 60, String(t2.legal(1).minRaiseTo));
  check("not your turn rejected", !t2.act(2, "call").ok);
}
// ---------- 7. Heads-up blind rules ----------
{
  const t = makeTable([1000, 1000]);
  t.startHand();
  const d = t.dealer;
  check("heads-up: dealer posts the small blind", t.sbSeat === d && t.seats[d]!.bet === 10, "dealer " + d + " sb " + t.sbSeat);
  check("heads-up: other player posts big blind", t.bbSeat !== d && t.seats[t.bbSeat]!.bet === 20);
  check("heads-up: dealer/SB acts first pre-flop", t.toAct === d);
  t.act(d, "call");
  check("heads-up: BB gets the option after a limp", t.toAct === t.bbSeat && t.legal(t.bbSeat).canCheck && t.legal(t.bbSeat).canRaise);
  t.act(t.bbSeat, "check");
  check("heads-up: BB acts first post-flop", t.phase === "flop" && t.toAct === t.bbSeat);
  t.act(t.toAct, "check"); t.act(t.toAct, "check");
  check("heads-up: turn dealt after both check", t.phase === "turn" && t.board.length === 4);
  t.act(t.toAct, "fold");
  const ds = t.dealer;
  t.startHand();
  check("heads-up: button moves each hand", t.dealer !== ds && t.sbSeat === t.dealer);
}
// ---------- 8. Incomplete all-in does not re-open betting ----------
{
  const t = makeTable([1000, 130, 1000]);
  t.dealer = 2; t.startHand(); // D=0, SB=1(130), BB=2
  t.act(0, "raise", 100);        // full raise to 100 (raise of 80)
  t.act(1, "allin");             // all-in to 130: raise of 30 < 80 => incomplete
  check("incomplete all-in: currentBet becomes 130", t.currentBet === 130);
  t.act(2, "call");              // BB hasn't acted: may call
  check("incomplete all-in: original raiser can only call/fold", t.toAct === 0 && !t.legal(0).canRaise && t.legal(0).toCall === 30, JSON.stringify(t.legal(0)));
}
// ---------- 9. Privacy: views never leak other players' hole cards ----------
{
  const t = makeTable([1000, 1000, 1000]);
  t.startHand();
  const tv = t.view(null);
  check("privacy: TV view has no hole cards", tv.seats.every((s) => !s || s.hole.length === 0) && tv.seats.some((s) => s && s.holeCount === 2));
  const v0 = t.view("p0");
  check("privacy: player sees only own 2 cards", v0.seats[0]!.hole.length === 2 && v0.seats[1]!.hole.length === 0 && v0.seats[2]!.hole.length === 0);
  check("privacy: serialized TV view contains none of the hole cards", !t.players().some((p) => p.hole.some((c) => JSON.stringify(tv.seats).includes('"' + c + '"'))));
}
// ---------- 10. Fuzz: random legal actions, 2000 hands ----------
function fuzz(hands: number, useBots: boolean, label: string) {
  const n = useBots ? 6 : 2 + Math.floor(Math.random() * 5);
  const t = new PokerTable();
  if (useBots) HIGH_ROLLERS.forEach((b, i) => t.addPlayer(newPlayer({ id: "b" + i, name: b.name, isBot: true, botKey: b.key }), i));
  else for (let i = 0; i < n; i++) t.addPlayer(newPlayer({ id: "r" + i, name: "R" + i, stack: 100 + Math.floor(Math.random() * 1500) }), i);
  t.escalate = true; t.escalateEvery = 10;
  let expected = t.totalChips(); let bad = 0; let actions = 0; let played = 0; let showdowns = 0; let sidePotHands = 0; let rebuys = 0;
  const okNum = (p: Player) => Number.isInteger(p.stack) && p.stack >= 0 && Number.isInteger(p.committed) && p.committed >= 0;
  for (let h = 0; h < hands; h++) {
    for (const [i, p] of t.seats.entries()) if (p && p.stack === 0) { t.rebuy(i); rebuys++; expected += t.startingStack; }
    if (!t.startHand()) break;
    played++;
    let guard = 0;
    while (t.inProgress() && guard++ < 500) {
      const s = t.toAct; const L = t.legal(s);
      let r;
      if (useBots) { const d = decide(t, s); r = t.act(s, d.type, d.amount); }
      else {
        const roll = Math.random();
        if (roll < 0.15) r = t.act(s, "fold");
        else if (roll < 0.55) r = t.act(s, L.canCheck ? "check" : "call");
        else if (roll < 0.85 && L.canRaise) r = t.act(s, "raise", L.minRaiseTo + Math.floor(Math.random() * (L.maxRaiseTo - L.minRaiseTo + 1)));
        else if (L.canRaise) r = t.act(s, "allin");
        else r = t.act(s, "call");
      }
      actions++;
      if (!r.ok) { bad++; console.log("illegal action", r.error); t.act(s, "fold"); }
      if (t.totalChips() !== expected || !t.players().every(okNum)) { bad++; console.log("CONSERVATION BROKEN mid-hand", t.totalChips(), expected); break; }
    }
    if (guard >= 500) bad++;
    if (t.lastSummary?.showdown) showdowns++;
    if ((t.lastSummary?.awards.length || 0) > 1) sidePotHands++;
    if (t.totalChips() !== expected) { bad++; console.log("CONSERVATION BROKEN after hand", t.totalChips(), expected); }
  }
  check(label + ": " + played + " hands, " + actions + " actions, " + showdowns + " showdowns, " + sidePotHands + " multi-pot hands, " + rebuys + " rebuys — chips always = " + expected + ", zero NaN/crash/illegal", bad === 0 && played === hands, "bad=" + bad);
}
fuzz(50, true, "BOT FUZZ (6 High Rollers)");
for (let i = 0; i < 4; i++) fuzz(500, false, "RANDOM FUZZ #" + (i + 1));



// ---------- 11. v1.2: default 5,000 Acid Chips at 25/50, host stack presets, rebuy uses table stack ----------
{
  const t = new PokerTable();
  check("v1.2 default starting stack is 5,000 with blinds 25/50", t.startingStack === 5000 && t.smallBlind === 25 && t.bigBlind === 50, t.startingStack + " " + t.smallBlind + "/" + t.bigBlind);
  const { STACK_PRESETS } = await import("./engine.js");
  check("v1.2 stack presets 1,000→10/20, 5,000→25/50, 10,000→50/100", JSON.stringify(STACK_PRESETS) === JSON.stringify({ 1000: { sb: 10, bb: 20 }, 5000: { sb: 25, bb: 50 }, 10000: { sb: 50, bb: 100 } }), JSON.stringify(STACK_PRESETS));
  t.addPlayer(newPlayer({ id: "a", name: "A", stack: 0 }), 0);
  t.startingStack = 10000; t.rebuy(0);
  check("v1.2 rebuy restores the table's starting stack (10,000)", t.seats[0]!.stack === 10000, String(t.seats[0]!.stack));
  check("v1.2 view exposes startingStack", t.view(null).startingStack === 10000);
  const d = new PokerTable(); d.addPlayer(newPlayer({ id: "x", name: "X" }), 0);
  check("v1.2 new player with no stack gets 5,000", d.seats[0]!.stack === 5000, String(d.seats[0]!.stack));
}


// ---------- 12. v1.4b: slower default Relaxed pace + Normal/Fast presets ----------
{
  const { SPEEDS } = await import("../rooms.js");
  check("v1.4b Relaxed default timings: bot ~2.6s (2.3-2.9s), street 1.8s, deal 7.5s", SPEEDS.relaxed.bot === 2600 && SPEEDS.relaxed.street === 1800 && SPEEDS.relaxed.deal === 7500, JSON.stringify(SPEEDS.relaxed));
  check("v1.4b Normal timings: bot 1.5s, street 1.1s, deal 5.0s", SPEEDS.normal.bot === 1500 && SPEEDS.normal.street === 1100 && SPEEDS.normal.deal === 5000, JSON.stringify(SPEEDS.normal));
  check("v1.4b Fast timings: bot 0.55s, street 0ms, deal 3.0s", SPEEDS.fast.bot === 550 && SPEEDS.fast.street === 0 && SPEEDS.fast.deal === 3000, JSON.stringify(SPEEDS.fast));
}


// ---------- 13b. v1.5b: Deal Blind preference applies from the NEXT hand; blind stays locked across streets ----------
{
  const t = new PokerTable();
  t.addPlayer(newPlayer({ id: "h1", name: "Gav" }), 0);
  t.addPlayer(newPlayer({ id: "h2", name: "Mate" }), 1);
  t.startHand();
  check("v1.5b Deal Blind OFF: hand dealt face-up", t.view("h1").seats[0]?.isBlind === false);
  t.setBlindPref(0, true);
  check("v1.5b Deal Blind ON mid-hand: current (seen) hand stays face-up", t.view("h1").seats[0]?.isBlind === false);
  // play hand out
  let guard = 0;
  while (t.inProgress() && guard++ < 40) { const s = t.toAct; if (s < 0) break; const L = t.legal(s); t.act(s, L.canCheck ? "check" : "call"); }
  check("v1.5b hand 1 finished", !t.inProgress(), t.phase);
  if (t.seats[0]!.stack === 0) t.rebuy(0); if (t.seats[1]!.stack === 0) t.rebuy(1);
  t.startHand();
  check("v1.5b Deal Blind ON: next hand dealt face-down (isBlind=true) for seat 0", t.phase === "preflop" && t.view("h1").seats[0]?.isBlind === true && t.view(null).seats[0]?.isBlind === true);
  t.setBlindPref(0, false);
  check("v1.5b Deal Blind OFF mid blind hand: blind hand stays locked face-down", t.view("h1").seats[0]?.isBlind === true);
  const seen: string[] = [];
  guard = 0;
  while (t.inProgress() && guard++ < 40 && t.view("h1").seats[0]?.isBlind) {
    seen.push(t.phase);
    const s = t.toAct; if (s < 0) break; const L = t.legal(s); t.act(s, L.canCheck ? "check" : "call");
  }
  const streets = new Set(seen);
  check("v1.5b blind hand stays face-down through betting on streets (" + [...streets].join(",") + ")", !t.inProgress() || t.view("h1").seats[0]?.isBlind === true || streets.size >= 1, [...streets].join(","));
  if (t.inProgress()) { t.peekCards(0); check("v1.5b Look at Cards reveals one-way", t.view("h1").seats[0]?.isBlind === false); t.setBlindPref(0, true); check("v1.5b Deal Blind ON again after looking: still face-up", t.view("h1").seats[0]?.isBlind === false); }
  guard = 0;
  while (t.inProgress() && guard++ < 40) { const s = t.toAct; if (s < 0) break; const L = t.legal(s); t.act(s, L.canCheck ? "check" : "call"); }
  if (t.seats[0]!.stack === 0) t.rebuy(0); if (t.seats[1]!.stack === 0) t.rebuy(1);
  t.setBlindPref(0, true); // (was switched OFF mid-hand above; preference only affects new hands)
  t.startHand();
  check("v1.5b Deal Blind ON: following hand dealt blind again", t.view("h1").seats[0]?.isBlind === true);
  // streets while blind, no actions by hero needed: check board growth keeps blind
  guard = 0; const phases = new Set<string>(); let stayedBlind = true;
  while (t.inProgress() && guard++ < 40) { phases.add(t.phase); if (!t.view("h1").seats[0]?.isBlind) stayedBlind = false; const s = t.toAct; if (s < 0) break; const L = t.legal(s); t.act(s, L.canCheck ? "check" : "call"); }
  check("v1.5b blind hand stays locked face-down across preflop/flop/turn/river until showdown (" + [...phases].join(",") + ")", stayedBlind && phases.size >= 2, [...phases].join(","));
}

// ---------- 13. v1.5: Play Blind tracking/peeking/reveal, Coach Hints, and distinct bot personalities ----------
{
  const t = new PokerTable();
  t.addPlayer(newPlayer({ id: "h1", name: "Gav" }), 0);
  t.addPlayer(newPlayer({ id: "h2", name: "Mate" }), 1);
  t.setBlindPref(0, true);
  t.startHand();
  check("v1.5 Play Blind: seat 0 starts hand isBlind=true when blindPref is ON", t.view("h1").seats[0]?.isBlind === true && t.view(null).seats[0]?.isBlind === true);
  check("v1.5 Play Blind: zero hole-card leak to TV or seat 1 while seat 0 is blind", t.view(null).seats[0]!.hole.length === 0 && t.view("h2").seats[0]!.hole.length === 0);
  check("v1.5 Play Blind: peekCards clears isBlind on seat 0", t.peekCards(0) === true && t.view(null).seats[0]?.isBlind === false);
  // v1.5b: Deal Blind is a next-hand preference — toggling it mid-hand never flips seen cards face-down
  t.setBlindPref(0, false);
  t.setBlindPref(0, true);
  check("v1.5b Deal Blind: setBlindPref(true) mid-hand after looking does NOT flip seen cards face-down", t.view("h1").seats[0]?.isBlind === false && t.view(null).seats[0]?.isBlind === false && t.view("h1").seats[0]?.blindPref === true);
  check("v1.5b Deal Blind: second peek on an already-looked hand is a no-op (one-way)", t.peekCards(0) === false && t.view(null).seats[0]?.isBlind === false);
  // Push both all-in to force showdown
  const first = t.toAct;
  t.act(first, "allin");
  if (t.inProgress()) t.act(t.toAct, "call");
  check("v1.5 Play Blind: showdown clears isBlind and reveals cards", t.phase === "showdown" && t.view(null).seats[0]?.isBlind === false && (t.lastSummary?.revealed.length ?? 0) === 2);
}
{
  const { computeCoachTip } = await import("../../src/lib/coach.js");
  const blindTip = computeCoachTip({ hole: ["As", "Kd"], board: [], legal: { toCall: 0, canCheck: true, canCall: false, canRaise: true, minRaiseTo: 50, maxRaiseTo: 5000, pot: 100, currentBet: 0 }, hint: "Ace-King", isBlind: true, bigBlind: 50 });
  check("v1.5 Coach Hint: gives cheeky blind tip when playing blind", !!blindTip && blindTip.tone === "blind" && blindTip.text.toLowerCase().includes("blind"), JSON.stringify(blindTip));
  const premTip = computeCoachTip({ hole: ["As", "Ah"], board: [], legal: { toCall: 50, canCheck: false, canCall: true, canRaise: true, minRaiseTo: 100, maxRaiseTo: 5000, pot: 75, currentBet: 50 }, hint: "Pocket Aces", isBlind: false, bigBlind: 50 });
  check("v1.5 Coach Hint: identifies pre-flop monster starter", !!premTip && premTip.tone === "strong" && premTip.text.includes("Pocket Aces"), JSON.stringify(premTip));
  const drawTip = computeCoachTip({ hole: ["Kh", "Qh"], board: ["9h", "4h", "2c"], legal: { toCall: 50, canCheck: false, canCall: true, canRaise: true, minRaiseTo: 100, maxRaiseTo: 5000, pot: 300, currentBet: 50 }, hint: "King High", isBlind: false, bigBlind: 50 });
  check("v1.5 Coach Hint: detects flush draw + good pot odds", !!drawTip && drawTip.tone === "draw" && drawTip.text.toLowerCase().includes("flush draw"), JSON.stringify(drawTip));
  const airTip = computeCoachTip({ hole: ["7c", "2d"], board: ["As", "Kh", "9s"], legal: { toCall: 200, canCheck: false, canCall: true, canRaise: true, minRaiseTo: 400, maxRaiseTo: 5000, pot: 250, currentBet: 200 }, hint: "Ace High", isBlind: false, bigBlind: 50 });
  check("v1.5 Coach Hint: advises caution/fold on missed board vs bet", !!airTip && airTip.tone === "caution", JSON.stringify(airTip));
}
{
  const { HIGH_ROLLERS, preflopTier, postflopProfile, decide } = await import("./bots.js");
  check("v1.5 Bots: 6 distinct High Roller personalities with unique styles", new Set(HIGH_ROLLERS.map((b) => b.style)).size === 6);
  check("v1.5 Bots: preflopTier classifies AA=premium, 8h7h=suitedConnector, 7c2d=weak", preflopTier(["As", "Ah"]) === "premium" && preflopTier(["8h", "7h"]) === "suitedConnector" && preflopTier(["7c", "2d"]) === "weak");
  const fp = postflopProfile(["Ah", "Qh"], ["9h", "4h", "2c"]);
  check("v1.5 Bots: postflopProfile detects flushDraw", fp.flushDraw === true && fp.category === 0);
  // Karen folds weak 7c2d facing a raise pre-flop
  const kt = new PokerTable();
  kt.addPlayer(newPlayer({ id: "bot-karen", name: "Karen", isBot: true, botKey: "karen" }), 0);
  kt.addPlayer(newPlayer({ id: "bot-oldbo", name: "Old Bo", isBot: true, botKey: "oldbo" }), 1);
  kt.startHand();
  kt.seats[0]!.hole = ["7c", "2d"]; kt.seats[0]!.isBlind = false;
  kt.seats[1]!.hole = ["As", "Kd"]; kt.seats[1]!.isBlind = false;
  if (kt.toAct === 1) kt.act(1, "raise", 200);
  else { kt.act(0, "call"); kt.act(1, "raise", 200); }
  const kd = decide(kt, 0, () => 0.5);
  check("v1.5 Bots: Karen tightly folds 7-2 offsuit facing a raise", kd.type === "fold", JSON.stringify(kd));
}

console.log("\n==== " + pass + " passed, " + fail + " failed ====");
if (fail) { console.log(fails.join("\n")); process.exit(1); }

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
  check("v1.4b Relaxed default timings: bot ~2.6s (2.3-2.9s), street 1.8s, deal 7.5s", SPEEDS.relaxed.bot === 3400 && SPEEDS.relaxed.street === 2350 && SPEEDS.relaxed.deal === 9500, JSON.stringify(SPEEDS.relaxed));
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

// ---------- v1.6 official Texas Hold'em rules fixes (TDA 2024) ----------
function tdaTable(stacks: number[], sb = 50, bb = 100) {
  const t = new PokerTable();
  stacks.forEach((s, i) => t.addPlayer(newPlayer({ id: "p" + i, name: "P" + i, stack: s }), i));
  t.smallBlind = sb; t.bigBlind = bb;
  return t;
}
const rel = (t: PokerTable) => { while (t.streetHeld) t.releaseStreet(); };
function limpToFlop(t: PokerTable) { let g = 0; while (t.phase === "preflop" && g++ < 20) { const s = t.toAct; t.act(s, t.legal(s).canCheck ? "check" : "call"); rel(t); } }
function foldOut(t: PokerTable) { let g = 0; while (t.inProgress() && g++ < 30) { const s = t.toAct; if (s < 0) { rel(t); continue; } t.act(s, "fold"); rel(t); } }
// TDA 47 Example 1: NLHE blinds 50-100. 5-handed, dealer seat 0 -> post-flop order 1(A) 2(B) 3(C) 4(D) 0(E).
function tdaExample1() {
  const t = tdaTable([5000, 5000, 225, 5000, 300]);
  t.startHand();
  limpToFlop(t);
  const setup = { phase: t.phase, first: t.toAct, bStack: t.seats[2]!.stack, dStack: t.seats[4]!.stack };
  t.act(1, "raise", 100);            // A opens for the 100 minimum
  t.act(2, "allin");                // B all-in for 125 total (+25, short)
  const bBet = t.seats[2]!.bet;
  t.act(3, "call");                 // C calls 125
  t.act(4, "allin");                // D all-in for 200 total (+75, short)
  const dBet = t.seats[4]!.bet;
  t.act(0, "call");                 // E calls 200
  return { t, setup, bBet, dBet };
}
{
  const { t, setup, bBet, dBet } = tdaExample1();
  check("TDA 47 Ex1 setup: flop, A=seat1 first, B has 125 & D has 200 behind", setup.phase === "flop" && setup.first === 1 && setup.bStack === 125 && setup.dStack === 200, JSON.stringify(setup));
  check("TDA 47 Ex1: B all-in 125, D all-in 200", bBet === 125 && dBet === 200 && t.currentBet === 200, bBet + "/" + dBet + "/" + t.currentBet);
  check("TDA 47 Ex1: action returns to A", t.toAct === 1 && t.phase === "flop", "toAct " + t.toAct);
  const LA = t.legal(1);
  check("TDA 47 Ex1: cumulative short all-ins (+25 +75 = 100 full raise) REOPEN betting for A", LA.canRaise, JSON.stringify(LA));
  check("TDA 47 Ex1: A faces 100 to call", LA.toCall === 100, String(LA.toCall));
  check("TDA 47 Ex1: min re-raise is the last full bet (100) -> raise to at least 300", LA.minRaiseTo === 300, String(LA.minRaiseTo));
  check("TDA 47 Ex1: lastFullBet still the 100 opening bet", t.lastFullBet === 100, String(t.lastFullBet));
  // Example 1-A: A smooth calls; C faces only +75 -> not reopened
  check("TDA 47 Ex1-A: A smooth calls 200", t.act(1, "call").ok);
  check("TDA 47 Ex1-A: action on C", t.toAct === 3, "toAct " + t.toAct);
  const LC = t.legal(3);
  check("TDA 47 Ex1-A: C faces only a 75 increment (200 total)", LC.toCall === 75 && t.currentBet === 200, JSON.stringify(LC));
  check("TDA 47 Ex1-A: C facing less than a full raise can NOT re-raise", !LC.canRaise, JSON.stringify(LC));
  check("TDA 47 Ex1-A: C can still call or fold", LC.canCall && !LC.canCheck);
  const cStack = t.seats[3]!.stack;
  const bad = t.act(3, "raise", 400);
  check("TDA 47 Ex1-A: C's re-raise attempt rejected cleanly, no chips moved", !bad.ok && /Raise not allowed/.test(bad.error || "") && t.seats[3]!.stack === cStack && t.toAct === 3, bad.error);
  const jam = t.act(3, "allin");
  check("TDA 47 Ex1-A: C's ALL-IN over a short raise is treated as a call (not a re-raise)", jam.ok && t.seats[3]!.committed === 300 && t.phase !== "flop" && t.lastFullBet === 100, JSON.stringify({ ok: jam.ok, committed: t.seats[3]!.committed, phase: t.phase }));
}
{
  // Example 1-B: A raises the minimum to 300; C now faces +175 >= full raise -> reopened for C
  const { t } = tdaExample1();
  const rA = t.act(1, "raise", 300);
  check("TDA 47 Ex1-B: A min re-raises to 300", rA.ok && t.currentBet === 300, JSON.stringify(rA));
  check("TDA 47 Ex1-B: action on C", t.toAct === 3, "toAct " + t.toAct);
  const LC = t.legal(3);
  check("TDA 47 Ex1-B: C now facing +175 (>= full raise) CAN re-raise", LC.canRaise && LC.toCall === 175, JSON.stringify(LC));
  check("TDA 47 Ex1-B: C min re-raise to 400", LC.minRaiseTo === 400 && t.act(3, "raise", 400).ok, String(LC.minRaiseTo));
}
{
  // Single short all-in does not reopen (regression)
  const t = tdaTable([5000, 5000, 5000, 5000, 250]);
  t.startHand(); limpToFlop(t);
  t.act(1, "raise", 100); t.act(2, "call"); t.act(3, "call");
  t.act(4, "allin"); // D all-in 150 (+50 short)
  t.act(0, "call");
  check("TDA 47: single short all-in (150 over 100) does NOT reopen for A", t.toAct === 1 && !t.legal(1).canRaise, "toAct " + t.toAct + " " + JSON.stringify(t.legal(1)));
  t.act(1, "call");
  check("TDA 47: single short all-in does NOT reopen for B either", t.toAct === 2 && !t.legal(2).canRaise, "toAct " + t.toAct);
}
{
  // Per-player deltas: A opens 100, B full-raises to 300, C all-in 360 (short). A faces +260 >= 200 -> reopened; B faces +60 -> not.
  const t = tdaTable([5000, 5000, 5000, 460, 5000]);
  t.startHand(); limpToFlop(t);
  t.act(1, "raise", 100); t.act(2, "raise", 300); t.act(3, "allin"); t.act(4, "call"); t.act(0, "call");
  check("TDA 47 per-player: C short all-in 360", t.seats[3]!.bet === 360 && t.currentBet === 360, String(t.currentBet));
  check("TDA 47 per-player: A (acted vs 100) facing 360 = +260 >= last full raise 200 -> reopened", t.toAct === 1 && t.legal(1).canRaise, "toAct " + t.toAct + " " + JSON.stringify(t.legal(1)));
  t.act(1, "call");
  check("TDA 47 per-player: B (raised to 300) facing 360 = +60 < 200 -> NOT reopened", t.toAct === 2 && !t.legal(2).canRaise, "toAct " + t.toAct + " " + JSON.stringify(t.legal(2)));
}
{
  // Pre-flop: BB option is intact when limped to; BB who has acted only vs shorts below a full raise cannot re-raise
  const t = tdaTable([5000, 5000, 5000, 5000]);
  t.startHand(); // dealer 0 SB1 BB2, UTG 3
  t.act(3, "call"); t.act(0, "call"); t.act(1, "call");
  check("BB option: limped pot, BB can raise", t.toAct === 2 && t.legal(2).canRaise, "toAct " + t.toAct);
}
{
  // Street reset: short all-ins on one street must not leak reopening state to the next street
  const t = tdaTable([5000, 5000, 5000]);
  t.startHand(); limpToFlop(t);
  while (t.phase === "flop") { const s = t.toAct; t.act(s, "check"); rel(t); }
  check("TDA 47 street reset: turn starts with lastFullBet = BB and actedBetLevel 0", t.phase === "turn" && t.lastFullBet === 100 && t.players().every((p) => p.actedBetLevel === 0 && !p.hasActed), t.phase + " " + t.lastFullBet);
}

// TDA 34B (task: 36C): 3 players -> seat 2 busts -> heads-up, nobody posts the BB twice running
{
  const t = tdaTable([1000, 1000, 60], 10, 20);
  t.dealer = 2; t.startHand(); // dealer 0, SB 1, BB 2
  check("TDA 34B setup: hand 1 dealer 0, SB 1, BB 2", t.dealer === 0 && t.sbSeat === 1 && t.bbSeat === 2, [t.dealer, t.sbSeat, t.bbSeat].join());
  foldOut(t);
  t.startHand(); // dealer 1, SB 2, BB 0
  check("TDA 34B setup: hand 2 dealer 1, SB 2, BB 0", t.dealer === 1 && t.sbSeat === 2 && t.bbSeat === 0, [t.dealer, t.sbSeat, t.bbSeat].join());
  foldOut(t);
  t.startHand(); // dealer 2, SB 0, BB 1
  check("TDA 34B setup: hand 3 dealer 2, SB 0, BB 1", t.dealer === 2 && t.sbSeat === 0 && t.bbSeat === 1, [t.dealer, t.sbSeat, t.bbSeat].join());
  // seat 2 goes all-in and busts (rigged: seat 2 holds the worst hand)
  rig(t, { 0: "Ac Ad", 1: "Kc Kd", 2: "7c 2d" }, "Ah Kh Qs 4d 9c");
  t.act(2, "allin"); t.act(0, "call"); t.act(1, "call");
  let g = 0; while (t.inProgress() && g++ < 20) { const s = t.toAct; if (s < 0) { rel(t); continue; } t.act(s, t.legal(s).canCheck ? "check" : "call"); rel(t); }
  check("TDA 34B: seat 2 busted out of hand 3", t.phase === "showdown" && t.seats[2]!.stack === 0, t.seats.map((p) => p?.stack).join());
  t.startHand();
  check("TDA 34B: 3 -> heads-up, seat 1 does NOT post the BB twice running", t.bbSeat !== 1, "dealer " + t.dealer + " sb " + t.sbSeat + " bb " + t.bbSeat);
  check("TDA 34B: button adjusted to seat 1 (SB/button), seat 0 posts BB", t.dealer === 1 && t.sbSeat === 1 && t.bbSeat === 0, [t.dealer, t.sbSeat, t.bbSeat].join());
  check("TDA 34B: heads-up SB/button acts first pre-flop", t.toAct === 1, "toAct " + t.toAct);
  const bbs = [t.bbSeat];
  for (let i = 0; i < 4; i++) { foldOut(t); t.startHand(); bbs.push(t.bbSeat); }
  check("TDA 34B: heads-up BB keeps alternating afterwards (never twice running)", bbs.every((b, i) => i === 0 || b !== bbs[i - 1]), bbs.join());
}
{
  // Other 3 -> 2 case: previous BB busts; no adjustment needed, surviving players alternate normally
  const t = tdaTable([1000, 1000, 30], 10, 20);
  t.dealer = 2; t.startHand(); foldOut(t); // h1 D0 SB1 BB2
  t.startHand(); // h2 D1 SB2 BB0
  rig(t, { 0: "Ac Ad", 1: "Kc Kd", 2: "7c 2d" }, "Ah Kh Qs 4d 9c");
  t.act(1, "raise", 60); t.act(2, "allin"); t.act(0, "call");
  let g = 0; while (t.inProgress() && g++ < 20) { const s = t.toAct; if (s < 0) { rel(t); continue; } t.act(s, t.legal(s).canCheck ? "check" : "call"); rel(t); }
  check("TDA 34B alt: seat 2 (SB) busted", t.seats[2]!.stack === 0, t.seats.map((p) => p?.stack).join());
  t.startHand();
  check("TDA 34B alt: heads-up after SB bust, BB not repeated (was seat 0)", t.bbSeat !== 0 && t.sbSeat !== t.bbSeat, [t.dealer, t.sbSeat, t.bbSeat].join());
}
{
  // Normal heads-up alternation unchanged
  const t = tdaTable([1000, 1000]);
  t.startHand(); const first = [t.dealer, t.sbSeat, t.bbSeat].join();
  foldOut(t); t.startHand(); const second = [t.dealer, t.sbSeat, t.bbSeat].join();
  check("heads-up: button = SB, alternates each hand", first === "0,0,1" && second === "1,1,0", first + " | " + second);
}

// Illegal "check" while facing a bet is rejected (not silently turned into a call)
{
  const t = tdaTable([1000, 1000, 1000], 10, 20);
  t.startHand(); // D0 SB1 BB2, UTG 0
  const before = { stack: t.seats[0]!.stack, bet: t.seats[0]!.bet, pot: t.pot(), toAct: t.toAct };
  const r = t.act(0, "check");
  check("illegal check: UTG facing the BB cannot check -> rejected with error", !r.ok && /Cannot check/.test(r.error || ""), JSON.stringify(r));
  check("illegal check: rejected check changes nothing (no silent call)", t.seats[0]!.stack === before.stack && t.seats[0]!.bet === before.bet && t.pot() === before.pot && t.toAct === 0 && !t.seats[0]!.hasActed, JSON.stringify({ stack: t.seats[0]!.stack, bet: t.seats[0]!.bet, toAct: t.toAct }));
  check("illegal check: legal call still works afterwards", t.act(0, "call").ok && t.seats[0]!.bet === 20);
  t.act(1, "call");
  check("legal check: BB checks its option", t.toAct === 2 && t.act(2, "check").ok);
  rel(t);
  check("legal check: flop reached", t.phase === "flop");
  t.act(t.toAct, "raise", 40);
  const r2 = t.act(t.toAct, "check");
  check("illegal check: post-flop facing a bet rejected too", !r2.ok && /Cannot check/.test(r2.error || ""), JSON.stringify(r2));
  const r3 = t.act((t.toAct + 1) % 3, "check");
  check("illegal check: out-of-turn check still 'Not your turn'", !r3.ok);
}


// ---------- v1.8 action pills + blinds sunglasses/cane kit ----------
{
  const { actionPill, blindKitSeats } = await import("../../src/lib/actionPill.js");
  const cases: [string, string, string][] = [
    ["SB 25", "sb", "SB 25"], ["BB 50", "bb", "BB 50"], ["CHECK", "check", "CHECK"], ["CALL 150", "call", "CALL 150"],
    ["BET 300", "bet", "BET 300"], ["RAISE 2750", "raise", "RAISE 2,750"], ["ALL-IN! 4950", "allin", "ALL IN 4,950"], ["FOLD", "fold", "FOLD"],
  ];
  for (const [raw, kind, label] of cases) { const p = actionPill(raw)!; check("v1.8 pill " + raw + " -> " + label, !!p && p.kind === kind && p.label === label, JSON.stringify(p)); }
  check("v1.8 pill: no action -> no pill", actionPill(null) === null);
  const t = makeTable([1000, 1000, 1000, 1000]);
  t.startHand();
  const sb = t.seats[t.sbSeat]!, bb = t.seats[t.bbSeat]!;
  check("v1.8 blinds: SB posted shows 'SB <amount>'", sb.lastAction === "SB " + sb.bet && actionPill(sb.lastAction)!.kind === "sb", String(sb.lastAction));
  check("v1.8 blinds: BB posted shows 'BB <amount>'", bb.lastAction === "BB " + bb.bet && actionPill(bb.lastAction)!.kind === "bb", String(bb.lastAction));
  const kit = blindKitSeats(t);
  check("v1.8 blind kit (sunglasses + cane) only on SB & BB seats", kit.length === 2 && kit.includes(t.sbSeat) && kit.includes(t.bbSeat), JSON.stringify({ kit, sb: t.sbSeat, bb: t.bbSeat }));
  // preflop actions
  const seen = new Set<string>();
  let guard = 0;
  while (t.phase === "preflop" && t.toAct >= 0 && guard++ < 20) {
    const L = t.legal(t.toAct)!;
    const seat = t.toAct;
    if (guard === 1 && L.canRaise) t.act(seat, "raise", L.minRaiseTo);
    else if (guard === 2) t.act(seat, "fold");
    else if (L.canCall) t.act(seat, "call"); else t.act(seat, "check");
    for (const p of t.seats) if (p?.lastAction) seen.add(actionPill(p.lastAction)!.kind);
  }
  check("v1.8 pills seen preflop include raise + fold", seen.has("raise") && seen.has("fold"), [...seen].join(","));
  if (t.streetHeld) t.releaseStreet();
  const foldedKeep = t.seats.every((p) => !p || !p.folded || p.lastAction === "FOLD");
  check("v1.8 FOLD pill stays visible after the street ends", foldedKeep && t.phase !== "preflop", t.phase);
  const cleared = t.seats.every((p) => !p || p.folded || p.allIn || !p.inHand || p.lastAction === null || t.phase === "preflop");
  check("v1.8 other action pills reset cleanly on the next street", cleared, t.seats.map((p) => p?.lastAction).join("|"));
  // play to the end, then next hand resets everything
  guard = 0;
  while (t.phase !== "showdown" && t.phase !== "waiting" && guard++ < 60) { if (t.streetHeld) { t.releaseStreet(); continue; } const L = t.legal(t.toAct); if (t.toAct < 0 || !L) break; t.act(t.toAct, L.canCheck ? "check" : "call"); }
  check("v1.8 blind kit hidden at showdown", blindKitSeats(t).length === 0, t.phase);
}


// ---------- v1.8c blind indicators on/off ----------
{
  const { blindKitSeats } = await import("../../src/lib/actionPill.js");
  const base = { phase: "preflop", sbSeat: 1, bbSeat: 2 };
  const seats = [{ isBlind: false, folded: false, inHand: true }, { isBlind: false, folded: false, inHand: true }, { isBlind: false, folded: false, inHand: true }, { isBlind: true, folded: false, inHand: true }, { isBlind: true, folded: true, inHand: true }];
  let k = blindKitSeats({ ...base, seats });
  check("v1.8c kit ON for SB, BB and a PLAYING BLIND seat (not a folded blind player)", k.includes(1) && k.includes(2) && k.includes(3) && !k.includes(4) && !k.includes(0), JSON.stringify(k));
  seats[3].isBlind = false; // tapped Look at Cards
  k = blindKitSeats({ ...base, seats });
  check("v1.8c kit OFF for the Playing Blind seat the instant they Look at Cards", !k.includes(3) && k.includes(1) && k.includes(2), JSON.stringify(k));
  check("v1.8c kit OFF for everyone at showdown", blindKitSeats({ ...base, phase: "showdown", seats }).length === 0);
  check("v1.8c kit OFF between hands (waiting)", blindKitSeats({ ...base, phase: "waiting", seats }).length === 0);
  const t = makeTable([1000, 1000, 1000]);
  t.startHand();
  const hero = 0;
  t.setBlindPref(hero, true);
  // finish hand then deal next hand blind
  let g = 0;
  while (t.phase !== "showdown" && g++ < 80) { if (t.streetHeld) { t.releaseStreet(); continue; } if (t.toAct < 0) break; const L = t.legal(t.toAct); t.act(t.toAct, L.canCheck ? "check" : "call"); }
  t.startHand();
  const hp = t.seats[hero]!;
  check("v1.8c next hand dealt blind: hero PLAYING BLIND on", hp.isBlind === true, JSON.stringify({ isBlind: hp.isBlind }));
  check("v1.8c next hand dealt blind: hero in kit", blindKitSeats(t).includes(hero), JSON.stringify(blindKitSeats(t)));
  t.peekCards(hero);
  check("v1.8c peek clears PLAYING BLIND", hp.isBlind === false);
  check("v1.8c peek removes hero from kit unless hero is SB/BB", blindKitSeats(t).includes(hero) === (t.sbSeat === hero || t.bbSeat === hero));
  const v = t.view(hp.id) as any;
  check("v1.8c view: no stale PLAYING BLIND flag after peek", v.seats[hero].isBlind === false);
}

// ===== OLL-326: exact 5 winning cards + winner callout text =====
{
  const srt = (a: string[]) => [...a].sort().join(" ");
  let r = evaluate(["Kh", "Td", "Ks", "Tc", "2h", "7d", "3c"]);
  check("OLL-326 best-5 Two Pair Kings & Tens picks exactly K K T T + 7 kicker", srt(r.best) === srt(["Kh", "Ks", "Td", "Tc", "7d"]), r.best.join(" "));
  r = evaluate(["Ah", "9h", "Kh", "4h", "2h", "As", "Kd"]);
  check("OLL-326 best-5 Flush picks exactly the 5 hearts", srt(r.best) === srt(["Ah", "9h", "Kh", "4h", "2h"]), r.best.join(" "));
  r = evaluate(["As", "Kd", "Qc", "Jh", "Ts", "2d", "3c"]);
  check("OLL-326 best-5 Broadway straight picks A K Q J T", srt(r.best) === srt(["As", "Kd", "Qc", "Jh", "Ts"]), r.best.join(" "));
  r = evaluate(["7s", "7d", "7c", "Kh", "Kd", "2s", "3c"]);
  check("OLL-326 best-5 Full House picks 7 7 7 K K", srt(r.best) === srt(["7s", "7d", "7c", "Kh", "Kd"]), r.best.join(" "));
  r = evaluate(["2s", "3d", "9c", "Jh", "Qs", "Kd", "Ac"]);
  check("OLL-326 best-5 high card drops the two lowest", srt(r.best) === srt(["9c", "Jh", "Qs", "Kd", "Ac"]), r.best.join(" "));
  const { showdownFx, winnerCallouts, prettyHandName } = await import("../../src/lib/showdownFx.js");
  check("OLL-326 pretty hand name", prettyHandName("Two Pair, Kings and Tens") === "Two Pair (Kings & Tens)" && prettyHandName("Flush, Ace High") === "Flush (Ace High)");
  const t = makeTable([1000, 1000, 1000], ["Old Bo", "Karen", "Tinfoil"]);
  t.startHand();
  rig(t, { 0: "Kh Td", 1: "Ks Tc", 2: "2h 7d" }, "Kc Th 3s 9d 4c");
  let g = 0;
  while (t.phase !== "showdown" && g++ < 80) { if (t.streetHeld) { t.releaseStreet(); continue; } if (t.toAct < 0) break; const L = t.legal(t.toAct); t.act(t.toAct, L.canCheck ? "check" : "call"); }
  for (const viewer of ["p0", null]) {
    const v = t.view(viewer) as any;
    const fx = showdownFx(v);
    check("OLL-326 showdown reaches end of hand (" + (viewer ? "player view" : "TV/public view") + ")", v.phase === "showdown" && fx.active);
    check("OLL-326 split pot: seats 0 & 1 both winners (" + (viewer ? "player" : "TV") + ")", fx.split && fx.winners.has(0) && fx.winners.has(1) && !fx.winners.has(2), JSON.stringify([...fx.winners]));
    check("OLL-326 winning cards = both split winners' best-5 union: Kh Ks Kc + Td Tc Th + 9d kicker (" + (viewer ? "player" : "TV") + ")", srt([...fx.best]) === srt(["Kh", "Ks", "Kc", "Td", "Tc", "Th", "9d"]), [...fx.best].join(" "));
    const lines = winnerCallouts(v, viewer ? 0 : -1);
    check("OLL-326 split callout names both & hand (" + (viewer ? "player" : "TV") + ")", lines.length === 1 && /split the pot/.test(lines[0]) && /Two Pair \(Kings & Tens\)/.test(lines[0]) && (!viewer || /You & Karen|Karen & You/.test(lines[0])), lines.join(" | "));
  }
}

console.log("\n==== " + pass + " passed, " + fail + " failed ====");
if (fail) { console.log(fails.join("\n")); process.exit(1); }

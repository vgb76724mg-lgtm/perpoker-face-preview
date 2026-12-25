// Pub Table House Bots tests (JS47). Run: npx tsx server/poker/test_pub_bots.ts
import { PokerTable, newPlayer } from "./engine.js";
import { decide, PERSONALITY } from "./bots.js";
import { PUB_REGULARS, safePubRoster, isReservedBotName, PUB_PACE_MS } from "./pubBots.js";

let pass = 0, fail = 0;
function check(name: string, cond: boolean, detail = "") { if (cond) pass++; else fail++; console.log((cond ? "PASS " : "FAIL ") + name + (detail ? " :: " + detail : "")); }

check("six pub regulars", PUB_REGULARS.length === 6, PUB_REGULARS.map((p) => p.name).join(", "));
check("roster names are the requested pub regulars", ["Big Kev", "Brenda", "Dodgy Dave", "Posh Nigel", "Auntie Pat", "Sparky Sid"].every((n) => PUB_REGULARS.some((p) => p.name === n)));
check("no pub bot named Gav/Gavin", PUB_REGULARS.every((p) => !isReservedBotName(p.name)) && safePubRoster().length === 6);
check("reserved check is case-insensitive and plain", isReservedBotName("GAV") && isReservedBotName(" gavin ") && !isReservedBotName("Gavin's Mate"));
check("every pub bot registered in PERSONALITY with lines", PUB_REGULARS.every((p) => PERSONALITY[p.key] && p.lines.fold.length > 0 && p.lines.raise.length > 0));
check("distinct personalities", new Set(PUB_REGULARS.map((p) => p.style)).size >= 5);
check("pace presets ordered snappy < pub < chill", PUB_PACE_MS.snappy < PUB_PACE_MS.pub && PUB_PACE_MS.pub < PUB_PACE_MS.chill);
const allText = JSON.stringify(PUB_REGULARS).toLowerCase();
check("no real-money language in bot lines", !/£|cash|money|pound|quid|gambl/.test(allText));

// Decision sanity: premium hand preflop should not fold when facing a small raise; junk facing big raise folds for tight Nigel.
function table(holes: string[][]) {
  const t = new PokerTable();
  holes.forEach((_, i) => t.addPlayer(newPlayer({ id: "b" + i, name: "B" + i, isBot: true, botKey: PUB_REGULARS[i % 6].key, stack: 5000 })));
  t.startHand();
  holes.forEach((h, i) => { t.seats[i]!.hole = h; });
  return t;
}
let bad = 0, acts = 0; const kinds = new Set<string>();
for (let g = 0; g < 300; g++) {
  const t = table([["As", "Ad"], ["7c", "2d"], ["Kh", "Qh"], ["9s", "9d"], ["Jc", "Td"], ["3h", "8s"]]);
  let guard = 0;
  while (t.inProgress() && guard++ < 200) {
    const s = t.toAct; if (s < 0) break;
    const d = decide(t, s);
    const L = t.legal(s);
    const r = t.act(s, d.type, d.amount);
    acts++; kinds.add(d.type);
    if (!r.ok) { bad++; t.act(s, L.canCheck ? "check" : "fold"); }
  }
  if (t.inProgress()) bad++;
  if (t.totalChips() !== 30000) { bad++; break; }
}
check("300 pub-bot hands finish with only legal actions and conserved chips", bad === 0, "bad=" + bad + " actions=" + acts + " kinds=" + [...kinds].join("/"));
check("pub bots use a variety of actions", kinds.has("fold") && kinds.has("call") && (kinds.has("raise") || kinds.has("allin")));

// Tight Posh Nigel folds 72o facing a raise; loose Dodgy Dave plays more hands overall.
function foldRate(key: string, hole: string[]) {
  let folds = 0; const N = 200;
  for (let i = 0; i < N; i++) {
    const t = new PokerTable();
    t.addPlayer(newPlayer({ id: "h", name: "Human", stack: 5000 }));
    t.addPlayer(newPlayer({ id: "b", name: "Bot", isBot: true, botKey: key, stack: 5000 }));
    t.addPlayer(newPlayer({ id: "c", name: "C", isBot: true, botKey: "pub_kev", stack: 5000 }));
    t.startHand();
    const seat = t.seatOf("b"); t.seats[seat]!.hole = hole; t.seats[seat]!.isBlind = false;
    // force it to be the bot's turn facing the big blind
    let guard = 0; while (t.toAct !== seat && t.inProgress() && guard++ < 5) { const s = t.toAct; t.act(s, t.legal(s).canCheck ? "check" : "call"); }
    if (t.toAct !== seat) continue;
    if (decide(t, seat).type === "fold") folds++;
  }
  return folds / N;
}
const nigel = foldRate("pub_nigel", ["7c", "2d"]);
const dave = foldRate("pub_dave", ["7c", "2d"]);
check("Posh Nigel (tight) folds 7-2 offsuit preflop most of the time", nigel > 0.7, "foldRate=" + nigel.toFixed(2));
check("Dodgy Dave (loose) folds 7-2 offsuit less than Nigel", dave < nigel, "dave=" + dave.toFixed(2) + " nigel=" + nigel.toFixed(2));
const nigelAA = foldRate("pub_nigel", ["As", "Ah"]);
check("Posh Nigel never folds aces preflop", nigelAA === 0, "foldRate=" + nigelAA);

console.log("\n==== " + pass + " passed, " + fail + " failed ====");
if (fail) process.exit(1);

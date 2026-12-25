// Perpoker Face — server-authoritative No-Limit Texas Hold'em table state machine (original code).
// FREE PLAY-MONEY CHIPS ONLY. No real money anywhere.
import { randomInt } from "node:crypto";
import { Card, evaluate, freshDeck, handHint, HandResult } from "./evaluator.js";

export type Phase = "waiting" | "preflop" | "flop" | "turn" | "river" | "showdown";
export type ActionType = "fold" | "check" | "call" | "raise" | "allin";
export const MAX_SEATS = 6;
// v1.2: Acid Chips (free play-money). Default 5,000 = 100 big blinds at 25/50. Host presets: 1,000 (10/20), 5,000 (25/50), 10,000 (50/100).
export const STARTING_STACK = 5000;
export const STACK_PRESETS: Record<number, { sb: number; bb: number }> = { 1000: { sb: 10, bb: 20 }, 5000: { sb: 25, bb: 50 }, 10000: { sb: 50, bb: 100 } };

export interface Player {
  id: string; name: string; isBot: boolean; botKey?: string; avatar?: string;
  stack: number; bet: number; committed: number; hole: Card[];
  inHand: boolean; folded: boolean; allIn: boolean; hasActed: boolean; actedRaiseCount: number; actedBetLevel: number;
  lastAction: string | null; sittingOut: boolean; busted: boolean; leaving: boolean; connected: boolean;
  rebuys: number;
  isBlind: boolean; blindPref: boolean;
}

export interface Pot { amount: number; eligible: number[] }
export interface PotAward extends Pot { winners: number[]; share: number[]; handName?: string }
export interface HandEvent { kind: "allin" | "bigRaise" | "bluffWin" | "badBeat" | "monster" | "bustOut"; seat: number; name: string; detail?: string }
export interface HandSummary {
  handNo: number; board: Card[]; showdown: boolean;
  awards: PotAward[];
  winners: { seat: number; name: string; amount: number; handName?: string }[];
  revealed: { seat: number; name: string; hole: Card[]; handName: string; category: number; best?: Card[] }[];
  events: HandEvent[];
  log: string[];
}

export interface Legal { toCall: number; canCheck: boolean; canCall: boolean; canRaise: boolean; minRaiseTo: number; maxRaiseTo: number; pot: number; currentBet: number }

/** Split committed chips into main pot + side pots. Pure & exported for tests. */
export function computePots(contribs: { seat: number; committed: number; live: boolean }[]): Pot[] {
  const levels = [...new Set(contribs.filter((c) => c.live && c.committed > 0).map((c) => c.committed))].sort((a, b) => a - b);
  const pots: Pot[] = [];
  let prev = 0;
  for (const L of levels) {
    let amount = 0;
    for (const c of contribs) amount += Math.min(c.committed, L) - Math.min(c.committed, prev);
    const eligible = contribs.filter((c) => c.live && c.committed >= L).map((c) => c.seat);
    const last = pots[pots.length - 1];
    if (last && last.eligible.length === eligible.length && last.eligible.every((s, i) => s === eligible[i])) last.amount += amount;
    else if (amount > 0) pots.push({ amount, eligible });
    prev = L;
  }
  // Anything committed above the top live level (only possible from folded players) joins the last pot.
  const leftover = contribs.reduce((s, c) => s + Math.max(0, c.committed - prev), 0);
  if (leftover > 0) {
    if (pots.length) pots[pots.length - 1].amount += leftover;
    else pots.push({ amount: leftover, eligible: contribs.filter((c) => c.live).map((c) => c.seat) });
  }
  return pots;
}

export function newPlayer(p: { id: string; name: string; isBot?: boolean; botKey?: string; avatar?: string; stack?: number }): Player {
  return { id: p.id, name: p.name, isBot: !!p.isBot, botKey: p.botKey, avatar: p.avatar, stack: p.stack ?? STARTING_STACK, bet: 0, committed: 0, hole: [],
    inHand: false, folded: false, allIn: false, hasActed: false, actedRaiseCount: 0, actedBetLevel: 0, lastAction: null, sittingOut: false, busted: false, leaving: false, connected: true, rebuys: 0, isBlind: false, blindPref: false };
}

export class PokerTable {
  seats: (Player | null)[] = Array(MAX_SEATS).fill(null);
  smallBlind = 25; bigBlind = 50; escalate = false;
  startingStack = STARTING_STACK; escalateEvery = 8;
  phase: Phase = "waiting";
  dealer = -1; sbSeat = -1; bbSeat = -1; toAct = -1;
  deck: Card[] = []; board: Card[] = [];
  currentBet = 0; minRaise = 0; fullRaiseCount = 0;
  // TDA 47A: size of the last FULL bet or raise this street (starts at the big blind; short all-ins never change it).
  lastFullBet = 0;
  // TDA 34B: big blind seat of the previous hand (so going heads-up never makes anyone post the BB twice running).
  lastBigBlindSeat = -1;
  handNo = 0; lastSummary: HandSummary | null = null; handEvents: HandEvent[] = []; log: string[] = [];
  rng: (n: number) => number = (n) => randomInt(n);
  turnStartedAt = 0;
  // v1.4 pacing: rooms can hold the table for a beat before the next street / showdown so chip tosses stay readable.
  deferStreets = false; streetHeld = false; private releasing = false; private heldFinish = false;

  addPlayer(p: Player, seat?: number): number {
    let s = seat ?? this.seats.findIndex((x) => x === null);
    if (s < 0 || s >= MAX_SEATS || this.seats[s]) s = this.seats.findIndex((x) => x === null);
    if (s < 0) return -1;
    p.inHand = false; this.seats[s] = p;
    return s;
  }
  removePlayer(seat: number) {
    const p = this.seats[seat]; if (!p) return;
    if (this.inProgress() && p.inHand && !p.folded) {
      p.leaving = true;
      if (this.toAct === seat) this.act(seat, "fold"); else { p.folded = true; p.lastAction = "FOLD"; this.afterExternalFold(); }
    } else if (this.inProgress() && p.inHand) { p.leaving = true; }
    else this.seats[seat] = null;
  }
  inProgress() { return this.phase === "preflop" || this.phase === "flop" || this.phase === "turn" || this.phase === "river"; }
  players(): Player[] { return this.seats.filter((p): p is Player => !!p); }
  seatOf(id: string): number { return this.seats.findIndex((p) => p?.id === id); }
  pot(): number { return this.players().reduce((s, p) => s + p.committed, 0); }
  totalChips(): number { return this.players().reduce((s, p) => s + p.stack + p.committed, 0); }
  eligibleToPlay(): number { return this.players().filter((p) => !p.sittingOut && !p.leaving && p.stack > 0).length; }

  private next(from: number, pred: (p: Player) => boolean): number {
    for (let i = 1; i <= MAX_SEATS; i++) { const s = (from + i + MAX_SEATS) % MAX_SEATS; const p = this.seats[s]; if (p && pred(p)) return s; }
    return -1;
  }
  private needsAction(p: Player) { return p.inHand && !p.folded && !p.allIn && (!p.hasActed || p.bet < this.currentBet); }
  private live(): Player[] { return this.players().filter((p) => p.inHand && !p.folded); }

  private shuffle() {
    const d = freshDeck();
    for (let i = d.length - 1; i > 0; i--) { const j = this.rng(i + 1); [d[i], d[j]] = [d[j], d[i]]; }
    this.deck = d;
  }
  private put(p: Player, amt: number) {
    const a = Math.max(0, Math.min(Math.floor(amt), p.stack));
    p.stack -= a; p.bet += a; p.committed += a;
    if (p.stack === 0 && p.inHand) p.allIn = true;
    return a;
  }

  startHand(): boolean {
    if (this.inProgress()) return false;
    // tidy up leavers and bust flags
    this.seats.forEach((p, i) => { if (p?.leaving) this.seats[i] = null; });
    for (const p of this.players()) {
      Object.assign(p, { bet: 0, committed: 0, hole: [], folded: false, allIn: false, hasActed: false, actedRaiseCount: 0, actedBetLevel: 0, lastAction: null, isBlind: false });
      if (p.stack <= 0) p.busted = true;
      p.inHand = !p.sittingOut && !p.busted && p.stack > 0;
    }
    const inHand = this.players().filter((p) => p.inHand);
    if (inHand.length < 2) { this.phase = "waiting"; return false; }
    this.handNo++;
    if (this.escalate && this.handNo > 1 && (this.handNo - 1) % this.escalateEvery === 0) { this.smallBlind *= 2; this.bigBlind *= 2; this.log.push("Blinds up! " + this.smallBlind + "/" + this.bigBlind); }
    this.handEvents = []; this.log = [];
    this.dealer = this.next(this.dealer, (p) => p.inHand);
    if (inHand.length === 2) {
      this.sbSeat = this.dealer; this.bbSeat = this.next(this.dealer, (p) => p.inHand);
      // TDA 34B: starting heads-up play, adjust the button so nobody posts the big blind twice in a row.
      if (this.lastBigBlindSeat >= 0 && this.bbSeat === this.lastBigBlindSeat) {
        this.dealer = this.bbSeat; this.sbSeat = this.dealer; this.bbSeat = this.next(this.dealer, (p) => p.inHand);
      }
    }
    else { this.sbSeat = this.next(this.dealer, (p) => p.inHand); this.bbSeat = this.next(this.sbSeat, (p) => p.inHand); }
    this.lastBigBlindSeat = this.bbSeat;
    this.shuffle(); this.board = [];
    for (let round = 0; round < 2; round++) { let s = this.dealer; for (let k = 0; k < inHand.length; k++) { s = this.next(s, (p) => p.inHand); this.seats[s]!.hole.push(this.deck.pop()!); } }
    // v1.5 Play Blind: honour human blindPref (/hand or /play Play Blind toggle) + occasional cheeky bot blind hand (~12% avg)
    const botBlindPct: Record<string, number> = { oldbo: 18, tinfoil: 16, prichard: 12, kim: 10, macron: 8, karen: 4 };
    for (const p of inHand) {
      if (!p.isBot) p.isBlind = !!p.blindPref;
      else p.isBlind = this.rng(100) < (botBlindPct[p.botKey || ""] ?? 12);
    }
    const sb = this.seats[this.sbSeat]!, bb = this.seats[this.bbSeat]!;
    this.put(sb, this.smallBlind); sb.lastAction = "SB " + sb.bet;
    this.put(bb, this.bigBlind); bb.lastAction = "BB " + bb.bet;
    this.currentBet = this.bigBlind; this.minRaise = this.bigBlind; this.fullRaiseCount = 0; this.lastFullBet = this.bigBlind;
    this.phase = "preflop";
    this.log.push("Hand #" + this.handNo + " — blinds " + this.smallBlind + "/" + this.bigBlind);
    const first = inHand.length === 2 ? this.sbSeat : this.next(this.bbSeat, (p) => p.inHand);
    this.toAct = -1;
    const p0 = this.seats[first]!;
    if (this.needsAction(p0)) this.setTurn(first); else this.advance(first);
    return true;
  }

  private setTurn(s: number) { this.toAct = s; this.turnStartedAt = Date.now(); }

  legal(seat: number): Legal {
    const p = this.seats[seat];
    const pot = this.pot();
    if (!p || !p.inHand || p.folded || p.allIn) return { toCall: 0, canCheck: false, canCall: false, canRaise: false, minRaiseTo: 0, maxRaiseTo: 0, pot, currentBet: this.currentBet };
    const owe = Math.max(0, this.currentBet - p.bet);
    const toCall = Math.min(owe, p.stack);
    const othersCanAct = this.live().some((o) => o !== p && !o.allIn);
    // TDA 47A: a player who already acted may re-raise only if, since they last acted, the bet has grown by at least
    // the last full bet/raise — including several short all-ins that add up to a full raise.
    const reopened = !p.hasActed || this.currentBet - p.actedBetLevel >= this.lastFullBet;
    const canRaise = p.stack > owe && reopened && othersCanAct;
    const maxRaiseTo = p.bet + p.stack;
    return { toCall, canCheck: owe === 0, canCall: owe > 0, canRaise, minRaiseTo: Math.min(this.currentBet + this.minRaise, maxRaiseTo), maxRaiseTo, pot, currentBet: this.currentBet };
  }

  act(seat: number, type: ActionType, amount?: number): { ok: boolean; error?: string } {
    if (!this.inProgress()) return { ok: false, error: "No hand in progress" };
    if (seat !== this.toAct) return { ok: false, error: "Not your turn" };
    const p = this.seats[seat]!;
    const L = this.legal(seat);
    const potBefore = this.pot();
    if (type === "check" && !L.canCheck) return { ok: false, error: "Cannot check — you must call, raise or fold" };
    if (type === "call" && L.canCheck) type = "check";
    if (type === "allin" && (!L.canRaise || p.bet + p.stack <= this.currentBet)) type = "call";
    if (type === "raise" && !L.canRaise) return { ok: false, error: "Raise not allowed" };
    switch (type) {
      case "fold": p.folded = true; p.lastAction = "FOLD"; break;
      case "check": p.lastAction = "CHECK"; break;
      case "call": { const a = this.put(p, L.toCall); p.lastAction = p.allIn ? "ALL-IN! " + p.bet : "CALL " + a; if (p.allIn) this.handEvents.push({ kind: "allin", seat, name: p.name }); break; }
      case "raise": case "allin": {
        let target = type === "allin" ? p.bet + p.stack : Math.floor(Number(amount));
        if (!Number.isFinite(target)) return { ok: false, error: "Bad amount" };
        if (target >= p.bet + p.stack) target = p.bet + p.stack;
        else if (target < L.minRaiseTo) return { ok: false, error: "Minimum raise is to " + L.minRaiseTo };
        const wasBet = this.currentBet === 0;
        this.put(p, target - p.bet);
        const raiseSize = target - this.currentBet;
        if (raiseSize >= this.minRaise) { this.minRaise = raiseSize; this.fullRaiseCount++; this.lastFullBet = raiseSize; }
        this.currentBet = Math.max(this.currentBet, target);
        p.lastAction = p.allIn ? "ALL-IN! " + target : (wasBet ? "BET " + target : "RAISE " + target);
        if (p.allIn) this.handEvents.push({ kind: "allin", seat, name: p.name });
        else if (raiseSize >= Math.max(potBefore * 0.75, this.bigBlind * 5)) this.handEvents.push({ kind: "bigRaise", seat, name: p.name, detail: String(target) });
        break;
      }
    }
    p.hasActed = true; p.actedRaiseCount = this.fullRaiseCount; p.actedBetLevel = this.currentBet;
    this.log.push(p.name + ": " + p.lastAction);
    this.advance(seat);
    return { ok: true };
  }

  private afterExternalFold() {
    if (this.live().length <= 1) { if (this.hold("finish")) return; this.finishHand(); }
    else if (this.toAct >= 0 && !this.needsAction(this.seats[this.toAct]!)) this.advance(this.toAct);
  }

  /** v1.4: pause before a street ends / hand finishes when the room wants an unhurried beat. */
  private hold(kind: "street" | "finish"): boolean {
    if (!this.deferStreets || this.releasing) return false;
    this.streetHeld = true; this.heldFinish = kind === "finish"; this.toAct = -1;
    return true;
  }
  /** v1.4: continue after the beat. Returns true if the table moved on. */
  releaseStreet(): boolean {
    if (!this.streetHeld) return false;
    this.streetHeld = false; this.releasing = true;
    try { if (this.heldFinish) this.finishHand(); else this.endStreet(); } finally { this.releasing = false; this.heldFinish = false; }
    return true;
  }

  private advance(from: number) {
    if (this.live().length <= 1) { if (this.hold("finish")) return; this.finishHand(); return; }
    const n = this.next(from, (p) => this.needsAction(p));
    if (n >= 0) { this.setTurn(n); return; }
    if (this.hold("street")) return;
    this.endStreet();
  }

  private dealBoard(n: number) { this.deck.pop(); for (let i = 0; i < n; i++) this.board.push(this.deck.pop()!); }

  private endStreet() {
    for (const p of this.players()) p.bet = 0;
    this.currentBet = 0; this.minRaise = this.bigBlind; this.fullRaiseCount = 0; this.lastFullBet = this.bigBlind;
    const canAct = this.live().filter((p) => !p.allIn);
    if (this.phase === "river") { this.finishHand(); return; }
    if (canAct.length <= 1) { // run it out
      while (this.board.length < 5) this.dealBoard(this.board.length === 0 ? 3 : 1);
      this.phase = "river"; this.finishHand(); return;
    }
    this.phase = this.phase === "preflop" ? "flop" : this.phase === "flop" ? "turn" : "river";
    this.dealBoard(this.phase === "flop" ? 3 : 1);
    for (const p of this.players()) { p.hasActed = false; p.actedRaiseCount = 0; p.actedBetLevel = 0; if (p.inHand && !p.folded && !p.allIn) p.lastAction = null; if (this.phase === "flop" && p.isBot && p.isBlind) p.isBlind = false; }
    this.log.push(this.phase.toUpperCase() + ": " + this.board.join(" "));
    const n = this.next(this.dealer, (p) => this.needsAction(p));
    if (n >= 0) this.setTurn(n); else this.endStreet();
  }

  private finishHand() {
    const live = this.live();
    const contribs = this.seats.map((p, seat) => p ? { seat, committed: p.committed, live: p.inHand && !p.folded } : null).filter((c): c is { seat: number; committed: number; live: boolean } => !!c);
    const pots = computePots(contribs);
    const showdown = live.length > 1;
    const results = new Map<number, HandResult>();
    if (showdown) for (const p of live) results.set(this.seatOf(p.id), evaluate([...p.hole, ...this.board]));
    const awards: PotAward[] = [];
    const won = new Map<number, number>();
    const orderFromDealer = (s: number) => (s - this.dealer - 1 + MAX_SEATS) % MAX_SEATS;
    for (const pot of pots) {
      let winners: number[];
      if (!showdown || pot.eligible.length === 1) winners = pot.eligible.length ? pot.eligible : [this.seatOf(live[0].id)];
      else { const best = Math.max(...pot.eligible.map((s) => results.get(s)!.score)); winners = pot.eligible.filter((s) => results.get(s)!.score === best); }
      winners.sort((a, b) => orderFromDealer(a) - orderFromDealer(b));
      const base = Math.floor(pot.amount / winners.length); let odd = pot.amount - base * winners.length;
      const share = winners.map(() => base + (odd-- > 0 ? 1 : 0));
      winners.forEach((s, i) => won.set(s, (won.get(s) || 0) + share[i]));
      awards.push({ ...pot, winners, share, handName: showdown && pot.eligible.length > 1 ? results.get(winners[0])!.name : undefined });
    }
    for (const [s, amt] of won) this.seats[s]!.stack += amt;
    const events = this.handEvents;
    const winnersList = [...won.entries()].map(([seat, amount]) => ({ seat, name: this.seats[seat]!.name, amount, handName: results.get(seat)?.name }));
    // fun events for voice/speech slots
    if (!showdown && live.length === 1 && this.board.length >= 3) {
      const w = live[0]; const r = evaluate([...w.hole, ...this.board]);
      if (r.category === 0) events.push({ kind: "bluffWin", seat: this.seatOf(w.id), name: w.name });
    }
    if (showdown) {
      for (const [s, r] of results) {
        if (r.category >= 7 && won.has(s)) events.push({ kind: "monster", seat: s, name: this.seats[s]!.name, detail: r.name });
        if (r.category >= 3 && !won.has(s)) events.push({ kind: "badBeat", seat: s, name: this.seats[s]!.name, detail: r.name });
      }
    }
    for (const p of this.players()) { p.bet = 0; p.committed = 0; if (showdown) p.isBlind = false; if (p.inHand && p.stack === 0) { p.busted = true; events.push({ kind: "bustOut", seat: this.seatOf(p.id), name: p.name }); } }
    for (const w of winnersList) this.log.push(w.name + " wins " + w.amount + (w.handName ? " with " + w.handName : ""));
    this.lastSummary = {
      handNo: this.handNo, board: [...this.board], showdown, awards, winners: winnersList, events, log: [...this.log],
      revealed: showdown ? [...results.entries()].map(([seat, r]) => ({ seat, name: this.seats[seat]!.name, hole: [...this.seats[seat]!.hole], handName: r.name, category: r.category, best: [...r.best] })) : [],
    };
    this.phase = "showdown"; this.toAct = -1;
  }

  /** v1.5: player peeks at their hole cards (clears isBlind for this hand). */
  peekCards(seat: number): boolean {
    const p = this.seats[seat];
    if (!p || !p.inHand || !p.isBlind) return false;
    p.isBlind = false;
    return true;
  }

  /** v1.5b Deal Blind: preference for NEW hands only. Toggling it never changes the current hand's
   *  cards (never flips already-seen cards face-down, and never reveals a blind hand). A blind hand
   *  is only revealed one-way by peekCards ("Look at Cards"), or at showdown. */
  /** OLL-354: "Go Blind" / "Peek" pill — share MY current-hand blind state with the table so every
   *  seat pill can show the compact 🙈 BLIND badge. Only flips the badge flag; cards are never revealed to others. */
  setPlayingBlind(seat: number, on: boolean): boolean {
    const p = this.seats[seat];
    if (!p) return false;
    if (on && (!this.inProgress() || !p.inHand || p.folded)) return false;
    if (p.isBlind === on) return false;
    p.isBlind = on;
    return true;
  }

  setBlindPref(seat: number, on: boolean): boolean {
    const p = this.seats[seat];
    if (!p) return false;
    p.blindPref = on;
    return true;
  }

  /** Additions 24 Dec 2026: "Bum Deal" — refund every committed chip from the current hand and reset to waiting (no payouts). */
  voidHand(): boolean {
    if (!this.inProgress() && !this.streetHeld) return false;
    for (const p of this.players()) {
      p.stack += p.committed;
      Object.assign(p, { bet: 0, committed: 0, hole: [], folded: false, allIn: false, hasActed: false, inHand: false, lastAction: null, isBlind: false });
    }
    this.board = []; this.deck = []; this.currentBet = 0; this.toAct = -1;
    this.streetHeld = false; this.heldFinish = false; this.phase = "waiting"; this.lastSummary = null; this.handEvents = [];
    if (this.handNo > 0) this.handNo--; // the spoiled hand doesn't count
    return true;
  }

  rebuy(seat: number): boolean {
    const p = this.seats[seat];
    if (!p || p.stack > 0 || (this.inProgress() && p.inHand)) return false;
    p.stack = this.startingStack; p.busted = false; p.sittingOut = false; p.rebuys++;
    return true;
  }

  /** Viewer-specific view. viewerId = null means a public/TV view. Hole cards of others are NEVER included until showdown. */
  view(viewerId: string | null) {
    const sd = this.phase === "showdown" && this.lastSummary?.showdown ? this.lastSummary : null;
    const viewerSeat = viewerId ? this.seatOf(viewerId) : -1;
    const seats = this.seats.map((p, i) => {
      if (!p) return null;
      const revealed = sd?.revealed.find((r) => r.seat === i);
      const own = i === viewerSeat;
      return {
        seat: i, name: p.name, isBot: p.isBot, botKey: p.botKey, avatar: p.avatar, stack: p.stack, bet: p.bet,
        inHand: p.inHand, folded: p.folded, allIn: p.allIn, lastAction: p.lastAction, busted: p.busted, connected: p.connected,
        hole: own ? [...p.hole] : revealed ? [...revealed.hole] : [],
        holeCount: p.inHand && !p.folded ? p.hole.length : 0,
        handName: revealed?.handName,
        isBlind: p.inHand && !p.folded && p.isBlind,
        blindPref: own ? p.blindPref : false,
      };
    });
    const me = viewerSeat >= 0 ? this.seats[viewerSeat]! : null;
    return {
      phase: this.phase, handNo: this.handNo, board: [...this.board], pot: this.pot(),
      dealer: this.dealer, sbSeat: this.sbSeat, bbSeat: this.bbSeat, toAct: this.toAct, turnStartedAt: this.turnStartedAt,
      smallBlind: this.smallBlind, bigBlind: this.bigBlind, escalate: this.escalate, currentBet: this.currentBet, startingStack: this.startingStack,
      seats, youSeat: viewerSeat,
      legal: me && this.toAct === viewerSeat ? this.legal(viewerSeat) : null,
      hint: me && me.hole.length === 2 ? handHint(me.hole, this.board) : "",
      summary: this.phase === "showdown" ? this.lastSummary : null,
      streetHeld: this.streetHeld,
    };
  }
}
export type TableView = ReturnType<PokerTable["view"]>;

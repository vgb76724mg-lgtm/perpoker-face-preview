// Perpoker Face — rooms, sockets, bot scheduling. FREE PLAY-MONEY ONLY.
import type { WebSocket } from "ws";
import { randomInt, randomUUID } from "node:crypto";
import { aoaLinkFrom, aoaOpen, aoaSync, aoaClose, aoaBeat, aoaTopup, AOA_TABLE_BEAT_MS } from "./aoaTableWallet.js";
import { aoaHouseReport } from "./aoaHouseBank.js"; // House Bank reporter (JS47)
import { PokerTable, newPlayer, MAX_SEATS, STACK_PRESETS, ActionType, type Player } from "./poker/engine.js";
import { decide, HIGH_ROLLERS, PERSONALITY, pickLine, Personality } from "./poker/bots.js";
import { safePubRoster, isPubBotKey, isReservedBotName, PUB_PACE_MS, type PubPace } from "./poker/pubBots.js";

export const OWNER_PIN = "4444";


// ===== AOA SOLO PAUSE (OLL-553, 27 Dec 2026, JS47). Isolated helper: while a SOLO table is paused from the pause menu,
// gameplay timers scheduled from now on wait; timers that fall due while paused are held and run on resume with the time they had left.
const aoaPauseRooms = new WeakSet<object>();
const aoaHeldTimers = new WeakMap<object, { fn: () => void; left: number }[]>();
function aoaSetTimeout(room: object, fn: () => void, ms?: number) {
  const due = Date.now() + (Number(ms) || 0);
  return setTimeout(function aoaTick() {
    if (room && aoaPauseRooms.has(room)) {
      const list = aoaHeldTimers.get(room) || [];
      list.push({ fn, left: Math.max(0, due - Date.now()) });
      aoaHeldTimers.set(room, list);
      return;
    }
    fn();
  }, ms);
}
function aoaSetPaused(room: object, on: boolean) {
  if (!room) return;
  if (on) { aoaPauseRooms.add(room); return; }
  if (!aoaPauseRooms.has(room)) return;
  aoaPauseRooms.delete(room);
  const list = aoaHeldTimers.get(room) || [];
  aoaHeldTimers.delete(room);
  for (const h of list) aoaSetTimeout(room, h.fn, h.left);
}
// ===== end AOA SOLO PAUSE =====
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ";
// v1.4 Game Speed dial. Relaxed is the new default (Gavin: "slightly slowing down the pace") so every bid can be watched flying into the pot.
export type GameSpeed = "relaxed" | "normal" | "fast";
export const SPEEDS: Record<GameSpeed, { bot: number; street: number; deal: number }> = {
  relaxed: { bot: 3400, street: 2350, deal: 9500 }, // v1.8b ~30% chiller (was 2600/1800/7500)
  normal: { bot: 1500, street: 1100, deal: 5000 },
  fast: { bot: 550, street: 0, deal: 3000 },
};
const DEFAULT_SPEED: GameSpeed = (["relaxed", "normal", "fast"] as string[]).includes(String(process.env.PF_DEFAULT_SPEED)) ? (process.env.PF_DEFAULT_SPEED as GameSpeed) : "relaxed";
// test hooks: env overrides keep automated E2E brisk
const ENV_BOT = process.env.PF_BOT_DELAY_MS ? Number(process.env.PF_BOT_DELAY_MS) : null;
const ENV_DEAL = process.env.PF_DEAL_DELAY_MS ? Number(process.env.PF_DEAL_DELAY_MS) : null;
const ENV_STREET = process.env.PF_STREET_DELAY_MS ? Number(process.env.PF_STREET_DELAY_MS) : null;
const rooms = new Map<string, Room>();

interface Client { ws: WebSocket; playerId: string | null; role: "player" | "tv" | "spectator"; name: string; room: Room | null; isHost: boolean; pendingSeat?: number; aoa?: any }
type Mode = "solo" | "online" | "tv";

function send(c: Client, msg: unknown) { if (c.ws.readyState === 1) c.ws.send(JSON.stringify(msg)); }
function cleanName(s: unknown, fallback: string) { const n = String(s ?? "").replace(/[^\p{L}\p{N} _.'!-]/gu, "").trim().slice(0, 14); return n || fallback; }
function newCode() { for (;;) { let c = ""; for (let i = 0; i < 4; i++) c += CODE_CHARS[randomInt(CODE_CHARS.length)]; if (!rooms.has(c)) return c; } }

export const EMOJI_ALLOWED = new Set(["😂", "😮", "👀", "🔥", "😎", "🙈", "👍", "💸"]);
export const EMOJI_COOLDOWN_MS = 1000;
export const EMOJI_TTL_MS = 4000;

// v1.3 player profile pics: "" (initials), "char:<key>", "emoji:<one emoji>", or a small image data URL (<= 60KB)
export const AVATAR_MAX_CHARS = 60 * 1024;
export function validAvatar(a: unknown): a is string {
  if (typeof a !== "string") return false;
  if (a === "") return true;
  if (/^char:(oldbo|kim|macron|prichard|karen|tinfoil|alice|tiggy_kid)$/.test(a)) return true;
  if (a.startsWith("emoji:")) { const e = a.slice(6); return e.length > 0 && e.length <= 8 && !/[<>"'\s\w]/.test(e); }
  if (a.length > AVATAR_MAX_CHARS) return false;
  const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(a);
  if (!m) return false;
  try { const buf = Buffer.from(m[2], "base64"); if (buf.length < 16) return false;
    if (m[1] === "jpeg") return buf[0] === 0xff && buf[1] === 0xd8;
    if (m[1] === "png") return buf.readUInt32BE(0) === 0x89504e47;
    return buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP";
  } catch { return false; }
}

class Room {
  // v1.3 emoji pop-ups (host dials: on/off + max per seat 1-2)
  emojiOn = true; emojiMax = 2; emojiSeq = 0;
  emojis = new Map<number, { id: number; emoji: string; at: number }[]>();
  emojiLast = new Map<string, number>();
  code = newCode(); table = new PokerTable(); clients = new Set<Client>();
  speed: GameSpeed = DEFAULT_SPEED; streetTimer: NodeJS.Timeout | null = null;
  botDelayOverride: number | null = null; streetDelayOverride: number | null = null; dealDelayOverride: number | null = null;
  bidTickerOn = true;
  // Additions 24 Dec 2026 (banked 19 Dec): AFK shot clock + "Bum Deal" majority vote. Multiplayer only (2+ real players).
  shotClockSec = 30; afkTimer: NodeJS.Timeout | null = null; afkKey = ""; afkEndsAt = 0;
  missedTurns = new Map<string, number>();
  bumVotes = new Set<string>(); bumHand = -1; bumNotice: { text: string; at: number } | null = null;
  // 1-tap Pub Table House Bots (owner dials behind PIN 4444)
  pubCap = 5; pubPace: PubPace = "pub"; pubBanterOn = true;
  autoDeal: boolean; botTimer: NodeJS.Timeout | null = null; dealTimer: NodeJS.Timeout | null = null; idleTimer: NodeJS.Timeout | null = null;
  chat: { from: string; text: string; at: number; emote?: boolean }[] = [];
  emittedEvents = 0; lastBanter = new Map<string, number>(); lastAnyBanter = 0; handSeen = 0;
  constructor(public mode: Mode) { this.autoDeal = mode === "solo"; this.table.deferStreets = true; rooms.set(this.code, this); }
  botDelay() { return ENV_BOT ?? this.botDelayOverride ?? SPEEDS[this.speed].bot; }
  streetDelay() { return ENV_STREET ?? this.streetDelayOverride ?? SPEEDS[this.speed].street; }
  dealDelay() { return ENV_DEAL ?? this.dealDelayOverride ?? SPEEDS[this.speed].deal; }

  addBots(count: number) {
    let added = 0;
    for (const pers of HIGH_ROLLERS) {
      if (added >= count) break;
      if (this.table.players().some((p) => p.botKey === pers.key)) continue;
      const seat = this.table.addPlayer(newPlayer({ id: "bot-" + pers.key, name: pers.name, isBot: true, botKey: pers.key, avatar: pers.avatar, stack: this.table.startingStack }));
      if (seat < 0) break; added++;
    }
    return added;
  }
  removeBots() { this.table.seats.forEach((p, i) => { if (p?.isBot) this.table.removePlayer(i); }); }
  pubCount() { return this.table.players().filter((p) => isPubBotKey(p.botKey) && !p.leaving).length; }
  /** Seat pub regulars until the pub-bot count reaches target (never above the owner cap, never a reserved name). */
  addPubBots(target: number) {
    let added = 0;
    const want = Math.min(this.pubCap, Math.max(0, target));
    // Shuffle-bag order so every regular, including Sparky Sid, gets a turn at the table.
    const roster = safePubRoster();
    for (let i = roster.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [roster[i], roster[j]] = [roster[j], roster[i]]; }
    for (const pers of roster) {
      if (this.pubCount() >= want) break;
      if (isReservedBotName(pers.name)) continue;
      if (this.table.players().some((p) => p.botKey === pers.key && !p.leaving)) continue;
      if (this.table.players().some((p) => p.name.trim().toLowerCase() === pers.name.toLowerCase())) continue;
      const seat = this.table.addPlayer(newPlayer({ id: "bot-" + pers.key, name: pers.name, isBot: true, botKey: pers.key, avatar: "pub", stack: this.table.startingStack }));
      if (seat < 0) break; added++;
    }
    return added;
  }
  clearPubBots() { this.table.seats.forEach((p, i) => { if (p?.isBot && isPubBotKey(p.botKey)) this.table.removePlayer(i); }); }
  canSeatBots(c: Client) { return this.isHostAction(c) || c.role === "tv" || (c.role === "player" && !!c.playerId && this.table.seatOf(c.playerId) >= 0); }
  // OLL-344: invited friends are never left as spectators while a House Player holds a seat.
  pending: { c: Client; seat: number }[] = [];
  reserved = new Set<number>();
  lateJoin = new Set<string>();
  // AOA TABLE WALLET (shared wallet) ----
  aoaLinks = new Map<string, any>(); // playerId -> link (kept while a seat stays after a disconnect)
  aoaSeatChips(link: any): number | null { return link && typeof link.seat === "number" ? link.seat : null; }
  aoaWealth(seat: number): number { const p = this.table.seats[seat]; return p ? p.stack + (p.committed || 0) : 0; }
  aoaSyncAll() {
    for (const [pid, link] of this.aoaLinks) { const s = this.table.seatOf(pid); if (s >= 0) void aoaSync(link, this.aoaWealth(s)); }
  }
  aoaLinkedWealth() {
    const m = new Map<string, number>();
    for (const pid of this.aoaLinks.keys()) { const s = this.table.seatOf(pid); if (s >= 0) m.set(pid, this.aoaWealth(s)); }
    return m;
  }
  aoaKeepLinked(before: Map<string, number>) {
    for (const [pid, w] of before) { const s = this.table.seatOf(pid); if (s >= 0) { const p = this.table.seats[s]!; p.stack = w; p.committed = 0; p.bet = 0; p.busted = w <= 0; } }
  }
  aoaCashOut(pid: string) {
    const link = this.aoaLinks.get(pid); if (!link) return;
    this.aoaLinks.delete(pid);
    const s = this.table.seatOf(pid);
    const p = s >= 0 ? this.table.seats[s] : null;
    let w = 0;
    if (p) { w = p.stack + (p.committed || 0); p.committed = 0; p.bet = 0; }
    void aoaClose(link, w);
    if (s >= 0) { if (this.table.inProgress()) this.table.removePlayer(s); this.table.seats[s] = null; }
  }

  seatHuman(c: Client): number {
    const waiting = this.pending.find((x) => x.c.playerId === c.playerId);
    if (waiting) { if (waiting.c !== c) { const i = this.pending.indexOf(waiting); this.pending[i] = { c, seat: waiting.seat }; } c.pendingSeat = waiting.seat; return waiting.seat; } // reconnect while waiting for the next deal
    const existing = c.playerId ? this.table.seatOf(c.playerId) : -1;
    if (existing >= 0 && c.aoa && c.aoa.fresh && this.mode === "solo") { /* solo never resumes an old seat */ }
    if (existing >= 0) { const p = this.table.seats[existing]!; p.connected = true; p.sittingOut = false; p.leaving = false; p.name = c.name; return existing; }
    let seat = this.table.addPlayer(newPlayer({ id: c.playerId!, name: c.name, stack: this.aoaSeatChips(c.aoa) ?? this.table.startingStack }));
    if (seat >= 0) return seat;
    const t = this.table;
    const botAt = (i: number) => { const p = t.seats[i]; return !!p?.isBot && !this.reserved.has(i); };
    const idx = t.seats.map((_, i) => i).filter(botAt);
    if (!idx.length) return -1;
    if (!t.inProgress()) { // between hands: a House Player gives up its seat straight away
      const b = idx.find((i) => !t.seats[i]!.inHand || t.seats[i]!.folded) ?? idx[0];
      t.seats[b] = null;
      return t.addPlayer(newPlayer({ id: c.playerId!, name: c.name, stack: this.aoaSeatChips(c.aoa) ?? t.startingStack }), b);
    }
    // hand in progress: a folded / not-dealt House Player can be swapped out right now (its chips stay in the pot)
    const folded = idx.find((i) => !t.seats[i]!.inHand || t.seats[i]!.folded);
    if (folded !== undefined) {
      const bot = t.seats[folded]!;
      const h = newPlayer({ id: c.playerId!, name: c.name, stack: bot.stack });
      Object.assign(h, { bet: bot.bet, committed: bot.committed, hole: bot.hole, inHand: bot.inHand, folded: bot.folded, allIn: bot.allIn, lastAction: bot.lastAction });
      t.seats[folded] = h; this.lateJoin.add(c.playerId!);
      return folded;
    }
    // every House Player is still live in this hand: reserve one (it leaves after this hand) and seat the friend there next deal
    const pick = idx.find((i) => i !== t.toAct) ?? idx[0];
    t.seats[pick]!.leaving = true; this.reserved.add(pick);
    c.pendingSeat = pick; this.pending.push({ c, seat: pick });
    return pick;
  }
  // refund the unfinished hand's bets, clear it, seat any waiting friend, and deal a fresh hand right away
  freshRestartForFriend(name: string) {
    const t = this.table;
    for (const tm of [this.botTimer, this.dealTimer, this.streetTimer]) if (tm) clearTimeout(tm);
    this.botTimer = null; this.dealTimer = null; this.streetTimer = null;
    if (t.inProgress()) { t.phase = "waiting"; for (const p of t.players()) { p.stack += p.committed; p.committed = 0; p.bet = 0; } }
    t.streetHeld = false; (t as any).heldFinish = false;
    t.board = []; t.toAct = -1;
    for (const p of t.players()) { p.hole = []; p.inHand = false; p.folded = false; p.allIn = false; p.lastAction = null; p.bet = 0; p.committed = 0; }
    // a reserved House Player leaves now so the waiting friend takes that seat in the fresh deal
    for (const { seat } of this.pending) { if (t.seats[seat]?.isBot) t.seats[seat] = null; }
    this.lateJoin.clear();
    this.sendAll({ t: "chat", from: "Dealer", text: name + " joined — fresh hand dealt, bets refunded! 🔄", at: Date.now() });
    this.autoDeal = true;
    this.startHand();
  }
  seatPending() {
    if (!this.pending.length) return;
    const t = this.table;
    for (const { c, seat } of this.pending) {
      const occ = t.seats[seat];
      if (occ?.isBot) t.seats[seat] = null;
      let s = !t.seats[seat] ? t.addPlayer(newPlayer({ id: c.playerId!, name: c.name, stack: this.aoaSeatChips(c.aoa) ?? t.startingStack }), seat) : t.addPlayer(newPlayer({ id: c.playerId!, name: c.name, stack: this.aoaSeatChips(c.aoa) ?? t.startingStack }));
      if (s < 0) { const b = t.seats.findIndex((p) => p?.isBot); if (b >= 0) { t.seats[b] = null; s = t.addPlayer(newPlayer({ id: c.playerId!, name: c.name, stack: this.aoaSeatChips(c.aoa) ?? t.startingStack }), b); } }
      c.pendingSeat = undefined;
      if (![...this.clients].includes(c)) { const ss = c.playerId ? t.seatOf(c.playerId) : -1; if (ss >= 0) t.seats[ss] = null; } // left while waiting
    }
    this.pending = []; this.reserved.clear();
  }
  isHostAction(c: Client) { return c.isHost || this.mode === "solo"; }

  // HOUSE BANK (JS47): no rake in Per'poker Face, so the house result is the House Players' (bots') net for the hand.
  // Reported as staked = the pot, paid out = pot - bots' net, so staked - paid out = bots' net. Hands with no real player are skipped.
  hbStart: any = null;
  hbDoneHand = -1;
  hbReport() {
    const t: any = this.table;
    const st = this.hbStart;
    if (t.phase !== "showdown" || !st || st.handNo !== t.handNo || this.hbDoneHand === t.handNo) return;
    this.hbDoneHand = t.handNo;
    const startById = new Map<string, any>();
    for (const x of st.seats) if (x) startById.set(x.id, x);
    let humans = 0, botNet = 0, pot = 0;
    t.seats.forEach((p: any, i: number) => {
      if (!p) return;
      const before = startById.get(p.id);
      if (!p.isBot) { humans++; }
      if (before && before.bot) botNet += Math.round(p.stack - before.w);
      if (before) pot += Math.max(0, Math.round(before.w - p.stack));
    });
    // players who left mid-hand: their starting chips still count toward the pot
    for (const x of st.seats) { if (x && !t.seats.some((p: any) => p && p.id === x.id)) { pot += Math.max(0, Math.round(x.w)); if (x.bot) botNet -= Math.round(x.w); } }
    const won = (t.lastSummary && t.lastSummary.awards || []).reduce((n: number, a: any) => n + (Number(a.amount) || 0), 0);
    if (won > 0) pot = Math.round(won);
    if (!humans) return;
    aoaHouseReport("poker", this.code, pot, pot - botNet);
  }

  broadcast() {
    try { this.hbReport(); } catch {}
    this.aoaSyncAll();
    for (const c of this.clients) {
      const view = this.table.view(c.role === "player" ? c.playerId : null);
      if (c.pendingSeat !== undefined && view.youSeat < 0) { // waiting friend sees the table from their reserved seat, without that House Player's cards
        view.youSeat = c.pendingSeat; view.legal = null; view.hint = "";
        const rs = view.seats[c.pendingSeat]; if (rs) { rs.hole = []; rs.holeCount = 0; rs.name = c.name; } // own reserved seat shows the friend's own name at the bottom, not the House Player's
      }
      if (this.table.inProgress()) { // OLL-344: friends seated mid-hand (multi-human table) show a cheeky angry "next hand" face
        for (const id of this.lateJoin) { const si = this.table.seatOf(id); if (si >= 0 && view.seats[si]) (view.seats[si] as any).waitingNext = true; }
        for (const x of this.pending) { if (view.seats[x.seat]) (view.seats[x.seat] as any).waitingNext = true; }
      }
      send(c, { t: "state", state: view, room: { waitingNextHand: c.pendingSeat !== undefined || (!!c.playerId && this.lateJoin.has(c.playerId) && this.table.inProgress()), code: this.code, mode: this.mode, autoDeal: this.autoDeal, isHost: this.isHostAction(c), role: c.role, playerId: c.playerId, humans: this.table.players().filter((p) => !p.isBot).length + this.pending.filter((x) => this.clients.has(x.c)).length, bots: this.table.players().filter((p) => p.isBot).length, freeSeats: this.table.seats.filter((s) => !s).length, emojiOn: this.emojiOn, emojiMax: this.emojiMax, speed: this.speed, botDelayMs: this.botDelayOverride, streetDelayMs: this.streetDelayOverride, dealDelayMs: this.dealDelayOverride, bidTickerOn: this.bidTickerOn, pubBots: this.pubCount(), pubCap: this.pubCap, pubPace: this.pubPace, pubBanterOn: this.pubBanterOn, ...this.afkMeta(c) } });
    }
  }
  sendAll(msg: unknown) { for (const c of this.clients) send(c, msg); }

  banter(pers: Personality | undefined, kind: keyof Personality["lines"], force = false) {
    if (!pers) return;
    if (isPubBotKey(pers.key) && !this.pubBanterOn) return;
    // Gavin: Old Bo ("Joe") speaks ONLY when he loses (lost showdown / bad beat / bust).
    if (pers.key === "oldbo" && kind !== "lose" && kind !== "bust") return;
    const now = Date.now();
    if (!force && (now - this.lastAnyBanter < 3500 || now - (this.lastBanter.get(pers.key) || 0) < 14000 || Math.random() > 0.45)) return;
    if (force && now - (this.lastBanter.get(pers.key) || 0) < 6000) return;
    this.lastAnyBanter = now; this.lastBanter.set(pers.key, now);
    this.sendAll({ t: "banter", botKey: pers.key, name: pers.name, avatar: pers.avatar, kind, text: pickLine(pers, kind), ...(isPubBotKey(pers.key) ? { holdMs: 2500 } : {}) });
  }

  flushEvents() {
    const evs = this.table.handEvents;
    while (this.emittedEvents < evs.length) {
      const e = evs[this.emittedEvents++];
      const p = this.table.seats[e.seat];
      this.sendAll({ t: "fx", kind: e.kind, seat: e.seat, name: e.name, botKey: p?.botKey || null, detail: e.detail || null });
    }
  }

  streetHeldSince = 0;
  streetWatchdog: ReturnType<typeof setInterval> | null = null;
  releaseHeldStreet() {
    const t = this.table;
    if (!t.streetHeld) return;
    try { t.releaseStreet(); } catch (e) { console.error("releaseStreet failed", e); (t as any).streetHeld = false; }
    try { this.afterChange(); } catch (e) { console.error("afterChange failed", e); try { this.broadcast(); } catch { /* ignore */ } }
  }
  ensureStreetWatchdog() {
    if (this.streetWatchdog) return;
    this.streetWatchdog = setInterval(() => {
      const t = this.table;
      if (t.streetHeld && !this.streetTimer && Date.now() - this.streetHeldSince > Math.max(1500, this.streetDelay()) + 3000) this.releaseHeldStreet();
    }, 1000);
    this.streetWatchdog.unref?.();
  }

  afterChange() {
    this.aoaSyncAll(); // AOA TABLE WALLET: report seat chips after every table change
    this.ensureStreetWatchdog();
    this.flushEvents();
    const t = this.table;
    if (t.streetHeld) { // v1.4: bets stay on the felt for a readable beat, then sweep into the pot as the next street / showdown lands
      // Arm the release FIRST so nothing in the broadcast can leave the table stuck on "Bets sweeping into the pot…".
      this.streetHeldSince = Date.now();
      if (!this.streetTimer) this.streetTimer = aoaSetTimeout(this, () => {
        this.streetTimer = null;
        this.releaseHeldStreet();
      }, this.streetDelay());
      try { this.broadcast(); } catch (e) { console.error("broadcast failed", e); }
      return;
    }
    if (t.phase === "showdown" && this.handSeen !== t.handNo) {
      this.handSeen = t.handNo;
      const s = t.lastSummary!;
      for (const w of s.winners) { const p = t.seats[w.seat]; if (p?.isBot && s.awards.some((a) => a.winners.includes(w.seat) && a.eligible.length > 1 || !s.showdown)) { this.banter(PERSONALITY[p.botKey!], "win", s.winners.length === 1 && w.amount >= t.bigBlind * 10); break; } }
      // v1.7: a bust-out already gets its own voice-slot line (fx bustOut), so skip the second "bust" banter — no double lines.
      for (const e of s.events) if (e.kind === "bustOut") { const p = t.seats[e.seat]; if (p?.isBot && p.botKey !== "oldbo") this.banter(PERSONALITY[p.botKey!], "bust", true); }
      { // Old Bo grumbles when he loses a contested pot (showdown loss, or caught bluffing when everyone folds to someone else)
        const bo = t.seats.findIndex((p) => p?.botKey === "oldbo");
        const bp = bo >= 0 ? t.seats[bo] : null;
        if (bp && bp.inHand && !s.winners.some((w) => w.seat === bo) && !(bp.busted && s.events.some((e) => e.kind === "bustOut" && e.seat === bo)) && !s.events.some((e) => e.kind === "badBeat" && e.seat === bo)) this.banter(PERSONALITY.oldbo, "lose", true); // v1.7: bad-beat voice-slot line already covers this loss
      }
      if (this.autoDeal) this.scheduleDeal();
    }
    this.broadcast();
    this.scheduleBot();
    this.scheduleAfk();
  }

  scheduleDeal(delay = this.dealDelay()) {
    if (this.dealTimer) clearTimeout(this.dealTimer);
    this.dealTimer = aoaSetTimeout(this, () => { this.dealTimer = null; this.startHand(); }, delay);
  }
  startHand() {
    const t = this.table;
    if (t.inProgress()) return false;
    t.seats.forEach((p, i) => { if (p?.isBot && p.stack <= 0) t.rebuy(i); }); // bots auto-rebuy
    this.lateJoin.clear();
    this.seatPending(); // OLL-344: invited friends waiting for a seat take their reserved House Player seat before the deal
    this.emittedEvents = 0;
    const ok = t.startHand();
    if (!ok) { this.broadcast(); return false; }
    // HOUSE BANK (JS47): note each seat's chips (stack + blinds) and who is a House Player at the deal.
    try { this.hbStart = { handNo: t.handNo, seats: t.seats.map((p) => p ? { id: p.id, bot: !!p.isBot, w: p.stack + (p.committed || 0) } : null) }; } catch {}
    this.afterChange();
    return true;
  }

  scheduleBot() {
    const t = this.table;
    if (this.botTimer || !t.inProgress() || t.toAct < 0) return;
    const p = t.seats[t.toAct]!;
    if (p.isBot) {
      const seat = t.toAct, hand = t.handNo;
      this.botTimer = aoaSetTimeout(this, () => {
        this.botTimer = null;
        if (t.toAct !== seat || t.handNo !== hand || !t.inProgress()) { this.scheduleBot(); return; }
        const d = decide(t, seat);
        const r = t.act(seat, d.type, d.amount);
        if (!r.ok) t.act(seat, t.legal(seat).canCheck ? "check" : "fold");
        const pers = PERSONALITY[p.botKey!];
        if (d.lineKind) this.banter(pers, d.lineKind, d.lineKind === "allin");
        this.afterChange();
      }, Math.round((isPubBotKey(p.botKey) && ENV_BOT === null && this.botDelayOverride === null ? PUB_PACE_MS[this.pubPace] : this.botDelay()) * (0.88 + Math.random() * 0.24)));
    } else if (!p.connected) {
      const seat = t.toAct;
      this.botTimer = aoaSetTimeout(this, () => { this.botTimer = null; if (t.toAct === seat && t.inProgress()) { t.act(seat, t.legal(seat).canCheck ? "check" : "fold"); this.afterChange(); } else this.scheduleBot(); }, 4000);
    }
  }

  // ---------- Additions 24 Dec 2026: AFK shot clock + Bum Deal vote ----------
  realPlayers(): Player[] { return this.table.players().filter((p) => !p.isBot); }
  multiHuman() { return this.realPlayers().filter((p) => p.connected).length >= 2; }

  afkMeta(c: Client) {
    const t = this.table;
    const seat = c.playerId ? t.seatOf(c.playerId) : -1;
    const voters = this.realPlayers().filter((p) => p.connected && p.inHand);
    const needed = Math.max(2, Math.ceil((voters.length * 2) / 3));
    return {
      shotClockSec: this.shotClockSec,
      shotEndsAt: this.afkTimer ? this.afkEndsAt : 0,
      shotSeat: this.afkTimer ? t.toAct : -1,
      multiHuman: this.multiHuman(),
      youSittingOut: seat >= 0 ? !!t.seats[seat]!.sittingOut : false,
      bumDeal: {
        open: this.multiHuman() && (t.inProgress() || t.streetHeld),
        votes: this.bumHand === t.handNo ? [...this.bumVotes].filter((id) => voters.some((p) => p.id === id)).length : 0,
        needed,
        youVoted: this.bumHand === t.handNo && !!c.playerId && this.bumVotes.has(c.playerId),
      },
      bumNotice: this.bumNotice && Date.now() - this.bumNotice.at < 6000 ? this.bumNotice.text : null,
    };
  }

  scheduleAfk() {
    const t = this.table;
    const seat = t.toAct;
    const p = seat >= 0 ? t.seats[seat] : null;
    const active = this.shotClockSec > 0 && this.multiHuman() && t.inProgress() && !t.streetHeld && !!p && !p.isBot && p.connected;
    const key = active ? t.handNo + ":" + seat + ":" + t.phase + ":" + p!.lastAction + ":" + t.board.length + ":" + p!.bet + ":" + t.currentBet : "";
    if (!active) { if (this.afkTimer) { clearTimeout(this.afkTimer); this.afkTimer = null; } this.afkKey = ""; return; }
    if (this.afkTimer && key === this.afkKey) return;
    if (this.afkTimer) clearTimeout(this.afkTimer);
    this.afkKey = key;
    const ms = this.shotClockSec * 1000;
    this.afkEndsAt = Date.now() + ms;
    const hand = t.handNo;
    this.afkTimer = aoaSetTimeout(this, () => {
      this.afkTimer = null;
      if (t.toAct !== seat || t.handNo !== hand || !t.inProgress()) { this.scheduleAfk(); return; }
      const q = t.seats[seat]!;
      const L = t.legal(seat);
      const r = t.act(seat, L.canCheck ? "check" : "fold");
      if (!r.ok) t.act(seat, "fold");
      q.lastAction = (L.canCheck ? "CHECK" : "FOLD");
      const missed = (this.missedTurns.get(q.id) || 0) + 1;
      this.missedTurns.set(q.id, missed);
      this.sendAll({ t: "chat", from: "Dealer", text: q.name + " ran out of time — auto-" + (L.canCheck ? "check" : "fold") + ".", at: Date.now() });
      if (missed >= 2) {
        q.sittingOut = true;
        this.sendAll({ t: "chat", from: "Dealer", text: q.name + " sat out after 2 missed turns. Tap I'm back to rejoin.", at: Date.now() });
      }
      this.afkKey = "";
      this.afterChange();
    }, ms);
    this.afkTimer.unref?.();
    this.broadcast();
  }

  bumDealVote(c: Client, seat: number) {
    const t = this.table;
    if (seat < 0 || !c.playerId || t.seats[seat]!.isBot) return;
    if (!this.multiHuman() || !(t.inProgress() || t.streetHeld)) return send(c, { t: "error", error: "Bum Deal is for tables with 2+ real players during a hand" });
    if (this.bumHand !== t.handNo) { this.bumVotes.clear(); this.bumHand = t.handNo; }
    if (this.bumVotes.has(c.playerId)) this.bumVotes.delete(c.playerId); else this.bumVotes.add(c.playerId);
    const voters = this.realPlayers().filter((p) => p.connected && p.inHand);
    const votes = [...this.bumVotes].filter((id) => voters.some((p) => p.id === id)).length;
    const needed = Math.max(2, Math.ceil((voters.length * 2) / 3));
    if (votes >= needed) {
      if (this.streetTimer) { clearTimeout(this.streetTimer); this.streetTimer = null; }
      if (this.dealTimer) { clearTimeout(this.dealTimer); this.dealTimer = null; }
      if (this.botTimer) { clearTimeout(this.botTimer); this.botTimer = null; }
      if (t.voidHand()) {
        this.bumNotice = { text: "🤢 Bum Deal! Stakes refunded — redealing.", at: Date.now() };
        this.sendAll({ t: "chat", from: "Dealer", text: "Bum Deal voted (" + votes + "/" + voters.length + "). All stakes refunded, redealing.", at: Date.now() });
        this.bumVotes.clear();
        this.handSeen = t.handNo;
        this.scheduleDeal(2500);
      }
    } else if (this.bumVotes.has(c.playerId)) {
      this.sendAll({ t: "chat", from: "Dealer", text: t.seats[seat]!.name + " calls Bum Deal (" + votes + "/" + needed + " votes).", at: Date.now() });
    }
    this.broadcast();
  }

  handle(c: Client, m: any) {
    const t = this.table;
    const seat = c.playerId ? t.seatOf(c.playerId) : -1;
    switch (m.t) {
      case "aoaPause": case "aoaResume": // AOA SOLO PAUSE: only a solo table pauses
        if (this.mode === "solo") aoaSetPaused(this, m.t === "aoaPause");
        return;
      case "action": {
        if (seat < 0) return send(c, { t: "error", error: "You're not seated" });
        if (seat >= 0 && t.seats[seat]) this.missedTurns.delete(t.seats[seat]!.id);
        const r = t.act(seat, m.action as ActionType, m.amount);
        if (!r.ok) return send(c, { t: "error", error: r.error });
        this.afterChange(); return;
      }
      case "peekCards": { // v1.5 Play Blind: player peeked at their hole cards
        if (seat >= 0 && t.peekCards(seat)) this.broadcast();
        return;
      }
      case "setPlayingBlind": { // OLL-354: Go Blind / Peek pill syncs this hand's blind badge to everyone
        if (seat >= 0 && t.setPlayingBlind(seat, !!m.on)) this.broadcast();
        return;
      }
      case "setBlind": { // v1.5 Play Blind toggle from /play or /hand
        if (seat >= 0 && t.setBlindPref(seat, !!m.on)) this.broadcast();
        return;
      }
      case "start": if (!this.isHostAction(c) && !(seat >= 0 && t.players().every((p) => p.isBot || !p.connected || p.id === c.playerId))) return send(c, { t: "error", error: "Only the host can deal" });
        if (!this.startHand()) send(c, { t: "error", error: "Need at least 2 players with chips — tap Fill Seats with Bots!" });
        this.autoDeal = m.autoDeal ?? true; this.broadcast(); return;
      case "fillBots": if (!this.isHostAction(c)) return; this.addBots(Math.max(0, Math.min(5, Number(m.count ?? MAX_SEATS)))); this.afterChange(); return;
      case "removeBots": if (!this.isHostAction(c)) return; this.removeBots(); this.afterChange(); return;
      // 1-tap Pub Table House Bots: any seated player or the TV can fill a quiet table.
      case "pubFill": if (!this.canSeatBots(c)) return; this.addPubBots(this.pubCap); this.afterChange(); return;
      case "pubAdd": if (!this.canSeatBots(c)) return; this.addPubBots(this.pubCount() + 1); this.afterChange(); return;
      case "pubClear": if (!this.canSeatBots(c)) return; this.clearPubBots(); this.afterChange(); return;
      case "pubSettings": {
        if (String(m.pin ?? "") !== OWNER_PIN) { send(c, { t: "error", error: "Owner PIN needed for House Bot settings" }); return; }
        if (Number.isInteger(m.cap)) this.pubCap = Math.max(1, Math.min(5, m.cap));
        if (m.pace === "snappy" || m.pace === "pub" || m.pace === "chill") this.pubPace = m.pace;
        if (typeof m.banter === "boolean") this.pubBanterOn = m.banter;
        this.broadcast(); return;
      }
      case "autoDeal": if (!this.isHostAction(c)) return; this.autoDeal = !!m.on; if (this.autoDeal && t.phase !== "preflop" && !t.inProgress()) this.scheduleDeal(1200); this.broadcast(); return;
      case "settings": if (!this.isHostAction(c)) return;
        if (!t.inProgress() && Number.isInteger(m.bigBlind) && m.bigBlind >= 2 && m.bigBlind <= 200) { t.bigBlind = m.bigBlind; t.smallBlind = Math.max(1, Math.floor(m.bigBlind / 2)); }
        if (typeof m.escalate === "boolean") t.escalate = m.escalate;
        if (Number.isInteger(m.startingStack) && STACK_PRESETS[m.startingStack]) {
          t.startingStack = m.startingStack;
          const b = STACK_PRESETS[m.startingStack]; t.smallBlind = b.sb; t.bigBlind = b.bb;
          if (!t.inProgress()) { const keep = this.aoaLinkedWealth(); for (const p of t.players()) { p.stack = t.startingStack; p.busted = false; } this.aoaKeepLinked(keep); }
          this.sendAll({ t: "chat", from: "Dealer", text: "Starting stack set to " + t.startingStack.toLocaleString() + " Acid Chips (blinds " + t.smallBlind + "/" + t.bigBlind + ")" + (t.inProgress() ? " — applies from the next new game." : "."), at: Date.now() });
        }
        if (m.speed === "relaxed" || m.speed === "normal" || m.speed === "fast") { this.speed = m.speed; if (m.botDelayMs === undefined) this.botDelayOverride = null; if (m.streetDelayMs === undefined) this.streetDelayOverride = null; if (m.dealDelayMs === undefined) this.dealDelayOverride = null; }
        if (m.botDelayMs === null) this.botDelayOverride = null;
        else if (typeof m.botDelayMs === "number" && Number.isFinite(m.botDelayMs)) this.botDelayOverride = Math.max(400, Math.min(5000, Math.round(m.botDelayMs)));
        if (m.streetDelayMs === null) this.streetDelayOverride = null;
        else if (typeof m.streetDelayMs === "number" && Number.isFinite(m.streetDelayMs)) this.streetDelayOverride = Math.max(0, Math.min(4000, Math.round(m.streetDelayMs)));
        if (m.dealDelayMs === null) this.dealDelayOverride = null;
        else if (typeof m.dealDelayMs === "number" && Number.isFinite(m.dealDelayMs)) this.dealDelayOverride = Math.max(2000, Math.min(12000, Math.round(m.dealDelayMs)));
        if (typeof m.bidTickerOn === "boolean") this.bidTickerOn = m.bidTickerOn;
        if (typeof m.emojiOn === "boolean") { this.emojiOn = m.emojiOn; if (!this.emojiOn) { this.emojis.clear(); this.sendAll({ t: "emojiClear" }); } }
        if (Number.isInteger(m.shotClockSec) && m.shotClockSec >= 0 && m.shotClockSec <= 120) { this.shotClockSec = m.shotClockSec; this.afkKey = ""; this.scheduleAfk(); }
        if (m.emojiMax === 1 || m.emojiMax === 2) { this.emojiMax = m.emojiMax; for (const [, l] of this.emojis) while (l.length > this.emojiMax) l.shift(); for (const [s, l] of this.emojis) this.sendAll({ t: "emojiSeat", seat: s, items: l }); }
        this.broadcast(); return;
      case "newGame": if (!this.isHostAction(c)) return;
        if (this.dealTimer) clearTimeout(this.dealTimer);
        if (t.inProgress()) { t.phase = "waiting"; for (const p of t.players()) { p.stack += p.committed; p.committed = 0; p.bet = 0; } }
        const base = STACK_PRESETS[t.startingStack];
        { const keep = this.aoaLinkedWealth(); for (const p of t.players()) { p.stack = t.startingStack; p.busted = false; p.inHand = false; p.hole = []; p.lastAction = null; p.folded = false; p.allIn = false; } this.aoaKeepLinked(keep); }
        if (this.streetTimer) { clearTimeout(this.streetTimer); this.streetTimer = null; }
        t.streetHeld = false;
        t.board = []; t.phase = "waiting"; t.toAct = -1; t.handNo = 0; t.smallBlind = base ? base.sb : 25; t.bigBlind = base ? base.bb : 50; t.lastSummary = null; this.handSeen = 0;
        this.sendAll({ t: "chat", from: "Dealer", text: "New game! Everyone back to " + t.startingStack.toLocaleString() + " free play-money Acid Chips.", at: Date.now() });
        this.broadcast(); if (this.autoDeal) this.scheduleDeal(1500); return;
      case "bumDealVote": { this.bumDealVote(c, seat); return; }
      case "sitIn": { // back from an AFK sit-out
        if (seat >= 0) { const p = t.seats[seat]!; p.sittingOut = false; this.missedTurns.delete(p.id); if (this.autoDeal && !t.inProgress() && !this.dealTimer && t.eligibleToPlay() >= 2) this.scheduleDeal(1200); this.broadcast(); }
        return;
      }
      case "rebuy": if (seat >= 0 && c.playerId && this.aoaLinks.has(c.playerId)) {
        const link = this.aoaLinks.get(c.playerId);
        void aoaTopup(link).then((add) => {
          const p = t.seats[seat];
          if (add > 0 && p) { p.stack += add; p.busted = false; if (this.autoDeal && !t.inProgress()) this.scheduleDeal(1500); }
          else send(c, { t: "error", error: "No chips left in your wallet." });
          this.broadcast();
        });
        return;
      }
      if (seat >= 0 && t.rebuy(seat)) { this.sendAll({ t: "chat", from: "Dealer", text: t.seats[seat]!.name + " grabbed a free rebuy (" + t.startingStack.toLocaleString() + " Acid Chips).", at: Date.now() }); if (this.autoDeal && !t.inProgress()) this.scheduleDeal(1500); this.broadcast(); } return;
      case "emoji": { // v1.3 phone emoji pop-ups beside the sender's seat (max 1-2 per seat, ~1s cooldown)
        if (!this.emojiOn) return;
        const seat = this.table.seatOf(c.playerId || "");
        if (seat < 0) return;
        const emoji = String(m.emoji || "");
        if (!EMOJI_ALLOWED.has(emoji)) return;
        const now = Date.now();
        if (now - (this.emojiLast.get(c.playerId!) || 0) < EMOJI_COOLDOWN_MS) return; // anti-spam
        this.emojiLast.set(c.playerId!, now);
        const list = (this.emojis.get(seat) || []).filter((e) => now - e.at < EMOJI_TTL_MS);
        list.push({ id: ++this.emojiSeq, emoji, at: now });
        while (list.length > this.emojiMax) list.shift(); // newest pushes out the oldest
        this.emojis.set(seat, list);
        this.sendAll({ t: "emojiSeat", seat, items: list });
        return;
      }
      case "avatar": { // v1.3 set own profile pic
        const seat = this.table.seatOf(c.playerId || "");
        if (seat < 0) return;
        if (!validAvatar(m.avatar)) { send(c, { t: "error", error: "Profile pic rejected — use a small photo (under 60KB), a character or an emoji." }); return; }
        this.table.seats[seat]!.avatar = m.avatar || undefined;
        this.broadcast(); return;
      }
      case "chat": {
        const text = String(m.text || "").slice(0, 120).trim(); if (!text) return;
        const msg = { t: "chat", from: c.role === "tv" ? "TV" : c.name, text, at: Date.now(), emote: !!m.emote };
        this.chat.push(msg); if (this.chat.length > 40) this.chat.shift();
        this.sendAll(msg); return;
      }
    }
  }
  join(c: Client) {
    this.clients.add(c); c.room = this;
    if (this.idleTimer) { clearTimeout(this.idleTimer); this.idleTimer = null; }
  }
  leave(c: Client) {
    if (this.mode === "solo") aoaSetPaused(this, false); // AOA SOLO PAUSE: leaving while paused lets the table carry on
    this.clients.delete(c);
    if (c.pendingSeat !== undefined && !this.table.inProgress()) { this.pending = this.pending.filter((x) => x.c !== c); }
    if (c.playerId) { const s = this.table.seatOf(c.playerId); const p = this.table.seats[s]; if (p && ![...this.clients].some((o) => o.playerId === c.playerId)) { p.connected = false; p.sittingOut = true; } }
    // Shared wallet: leaving / refreshing / disconnecting cashes the seat back into the wallet (unfinished bets returned).
    if (c.playerId && c.aoa && ![...this.clients].some((o) => o.playerId === c.playerId)) {
      if (this.mode === "solo" || false) this.aoaCashOut(c.playerId);
    }
    if (c.isHost && this.mode !== "solo") { const next = [...this.clients].find((o) => o.role === "tv") || [...this.clients].find((o) => o.role === "player"); if (next) next.isHost = true; }
    if (this.clients.size === 0) this.idleTimer = setTimeout(() => this.destroy(), 10 * 60 * 1000);
    else { this.broadcast(); this.scheduleBot(); }
  }
  destroy() { for (const tm of [this.botTimer, this.dealTimer, this.idleTimer, this.streetTimer]) if (tm) clearTimeout(tm); if (this.streetWatchdog) clearInterval(this.streetWatchdog); rooms.delete(this.code); }
}

export function attach(ws: WebSocket) {
  const c: Client = { ws, playerId: null, role: "spectator", name: "Player", room: null, isHost: false };
  ws.on("message", async (raw) => {
    let m: any; try { m = JSON.parse(String(raw)); } catch { return; }
    if (m && m.t === "ping") { send(c, { t: "pong", at: Date.now() }); return; }
    if (m.t === "hello") {
      if (c.room) return;
      c.aoa = aoaLinkFrom(m, "poker");
      if (c.aoa && m.mode !== "tv") {
        const chips = await aoaOpen(c.aoa);
        if (chips === null) c.aoa = null; else c.aoa.seat = chips;
        if (c.room) return;
      }
      c.playerId = typeof m.playerId === "string" && /^[\w-]{8,64}$/.test(m.playerId) ? m.playerId : randomUUID();
      const rawName = cleanName(m.name, "");
      const unnamed = !rawName || /^(you|mate)( \d+)?$/i.test(rawName);
      const mode = m.mode as string;
      if (mode === "tv") {
        // Connection resilience + ?room= (items 9/7, JS47): a TV that reconnects, or opens /tv?room=CODE, goes back to that same room.
        const wantTv = String(m.room || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
        const back = wantTv ? rooms.get(wantTv) : undefined;
        if (wantTv && !back && m.watch === true) {
          send(c, { t: "error", fatal: true, error: "Room " + wantTv + " not found. It may have closed." });
          return;
        }
        if (back) {
          c.room = back;
          c.role = "tv";
          c.playerId = null;
          back.join ? back.join(c) : back.clients.add(c);
          send(c, { t: "welcome", room: back.code, playerId: c.playerId, role: c.role, mode: back.mode, chat: back.chat });
          back.broadcast();
          return;
        }
      }
      if (mode === "solo" || mode === "create" || mode === "tv") {
        const room = new Room(mode === "solo" ? "solo" : mode === "tv" ? "tv" : "online");
        c.name = unnamed ? "Player 1" : rawName;
        room.join(c); c.isHost = true;
        if (mode === "tv") { c.role = "tv"; c.playerId = null; }
        else { c.role = "player"; if (c.aoa) room.aoaLinks.set(c.playerId!, c.aoa); room.seatHuman(c); }
        const bots = Math.max(0, Math.min(5, Number(m.bots ?? (mode === "solo" ? 5 : 0))));
        if (m.pubBots) room.addPubBots(Math.max(1, Math.min(5, Number(m.pubBots === true ? 5 : m.pubBots))));
        else room.addBots(bots);
        send(c, { t: "welcome", room: room.code, playerId: c.playerId, role: c.role, mode: room.mode, chat: room.chat });
        if (mode === "solo") room.scheduleDeal(700); else room.broadcast();
        return;
      }
      const code = String(m.room || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
      const room = rooms.get(code);
      if (!room) { send(c, { t: "error", error: "Room " + (code || "????") + " not found — check the 4-letter code", fatal: true }); return; }
      const prevSeat = c.playerId ? room.table.seatOf(c.playerId) : -1;
      if (!unnamed) c.name = rawName;
      else if (prevSeat >= 0) c.name = room.table.seats[prevSeat]!.name; // reconnect keeps its name
      else { let n = 1; const taken = new Set([...room.table.players().map((p) => p.name), ...room.pending.map((x) => x.c.name)]); while (taken.has("Player " + n)) n++; c.name = "Player " + n; }
      const humansBefore = room.table.players().filter((p) => !p.isBot).length;
      const wasMidHand = room.table.inProgress();
      room.join(c);
      if (m.spectate) c.role = "spectator";
      else { c.role = "player"; if (c.aoa) room.aoaLinks.set(c.playerId!, c.aoa); const seatedAt = room.seatHuman(c); if (seatedAt < 0) { c.role = "spectator"; send(c, { t: "error", error: "Table full — you're watching for now" }); } else if (mode === "hand") { room.table.setBlindPref(seatedAt, true); }
        // OLL-344: invited friend arrives mid-hand at a solo (1 human + House Players) table -> fresh hand straight away, friend dealt in
        if (seatedAt >= 0 && wasMidHand && humansBefore === 1 && prevSeat < 0) room.freshRestartForFriend(c.name);
        else if (seatedAt >= 0 && wasMidHand && humansBefore >= 2 && prevSeat < 0) { if (c.playerId) room.lateJoin.add(c.playerId); } }
      send(c, { t: "welcome", room: room.code, playerId: c.playerId, role: c.role, mode: room.mode, chat: room.chat });
      room.sendAll({ t: "chat", from: "Dealer", text: c.name + " sat down at the table 👋", at: Date.now() });
      if (room.autoDeal && !room.table.inProgress() && !room.dealTimer && room.table.eligibleToPlay() >= 2) room.scheduleDeal(1500);
      room.broadcast(); room.scheduleBot();
      return;
    }
    if (c.room) c.room.handle(c, m);
  });
  ws.on("close", () => { if (c.room) c.room.leave(c); else if (c.aoa) void aoaClose(c.aoa, c.aoa.seat || 0); });
}
export function roomCount() { return rooms.size; }

// AOA TABLE WALLET: keep-alive; seats left behind by a disconnected multiplayer phone are cashed back after the room ends.
setInterval(() => {
  for (const room of rooms.values()) {
    for (const [pid, link] of room.aoaLinks) {
      void aoaBeat(link);
      const s = room.table.seatOf(pid);
      const p = s >= 0 ? room.table.seats[s] : null;
      if (p && p.stack <= 0 && !room.table.inProgress()) {
        void aoaTopup(link).then((add) => { if (add > 0 && p.stack <= 0) { p.stack += add; p.busted = false; room.broadcast(); if (room.autoDeal && !room.dealTimer) room.scheduleDeal(1200); } });
      }
    }
  }
}, AOA_TABLE_BEAT_MS).unref();

// PLAYERS & TRAFFIC (JS47): light anonymous room snapshot; counts only, no names or wallet ids.
const pmSeen = new Map<string, any>();
export function aoaTrafficSnapshot() {
  return [...rooms.values()].map((room: any) => {
    const k = pmSeen.get(room.code) || { finished: 0, st: "" };
    const ph = room.table.phase;
    if (ph === "showdown" && k.st !== "showdown") k.finished++;
    k.st = ph; pmSeen.set(room.code, k);
    const humans = room.table.seats.filter((p: any) => p && !p.isBot).length;
    const tvs = [...room.clients].filter((c: any) => c.role === "tv").length;
    return { code: room.code, players: humans, tvs, started: room.table.handNo || 0, finished: Math.max(0, (room.table.handNo || 0) - (ph === "showdown" || ph === "waiting" ? 0 : 1)), state: ph };
  });
}
// Hello TV (JS47): codes of rooms currently open.
export function roomCodes() { return [...rooms.keys()].map(String); }

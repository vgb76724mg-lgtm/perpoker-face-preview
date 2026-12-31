import { useEffect, useRef, useState, useCallback } from "react";
import type { TableState, RoomMeta, ChatMsg, Banter, EmojiPop } from "./types";
import { sfx } from "../audio/sfx";
import { aoa } from "../audio/aoa";
import { voiceSlots } from "../audio/voiceSlots";
import { voiceSprinkle } from "../audio/voiceSprinkle";

// ---- Shared bells / horns / whistles / crowd snippets + favourite original Perp Boy tune loop (26 Dec 2026, JS47) ----
// Gentle background level, follows this game's sound + volume (and the music toggle for the tune loop), spaced by cooldowns.
type AoaSfxApi = { configure(o: { level: () => number }): void; play(n: string, o?: Record<string, unknown>): boolean; playPair(a: string, b: string, o?: Record<string, unknown>): boolean; playAlternate(k: string, a: string, b: string, o?: Record<string, unknown>): boolean; bedStart(o?: { gain?: number }): void; bedStop(): void };
const aoaSfx = (): AoaSfxApi | null => (typeof window !== "undefined" ? ((window as unknown as { AoaSfx?: AoaSfxApi }).AoaSfx ?? null) : null);
const aoaLevel = () => (sfx.s.sfxOn ? sfx.s.volume : 0);
const aoaMusicLevel = () => (sfx.s.sfxOn && sfx.s.musicOn ? sfx.s.volume : 0);
let aoaBedOn = false;
// Interval-only music (Gavin, 27 Dec 2026): background tunes only before the first deal and between hands
// (waiting / showdown). Silent while a hand is being played. Other layers (studio ragtime, saloon/lounge loop,
// fairground bed) read window.__aoaMusicInterval and listen for "aoa-music-interval".
function aoaSetMusicInterval(phase: string | undefined) {
  if (typeof window === "undefined") return;
  const interval = !phase || phase === "waiting" || phase === "showdown";
  const w = window as unknown as { __aoaMusicInterval?: boolean };
  if (w.__aoaMusicInterval === interval) return;
  w.__aoaMusicInterval = interval;
  try { window.dispatchEvent(new Event("aoa-music-interval")); } catch { /* */ }
  aoaSyncBed();
}
function aoaSyncBed() {
  const a = aoaSfx(); if (!a) return;
  try {
    a.configure({ level: aoaMusicLevel });
    // Dropped (Gavin, 27 Dec 2026): the Perp Boy tune bed is removed from this game entirely — never started.
    void aoaBedOn;
    try { a.bedStop(); } catch { /* */ }
  } catch { /* never break the table */ }
}
function aoaStinger(fn: (a: AoaSfxApi) => void) {
  const a = aoaSfx(); if (!a) return;
  try { a.configure({ level: aoaLevel }); fn(a); } catch { /* never break the table */ }
  aoaSyncBed();
}
if (typeof window !== "undefined") {
  try { sfx.subscribe(() => aoaSyncBed()); } catch { /* */ }
  const kick = () => aoaSyncBed();
  window.addEventListener("pointerdown", kick, { passive: true });
  window.addEventListener("touchend", kick, { passive: true });
  window.addEventListener("keydown", kick);
}
import { parodyVoices } from "../additions/parodyVoices";

export function playerId(): string {
  try {
    let id = localStorage.getItem("pf_player_id");
    if (!id) { id = (crypto as any).randomUUID ? crypto.randomUUID() : "p" + Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem("pf_player_id", id); }
    return id;
  } catch { return "p" + Math.random().toString(36).slice(2) + Date.now().toString(36); }
}
export function savedName(): string { try { return localStorage.getItem("pf_name") || ""; } catch { return ""; } }
export function saveName(n: string) { try { localStorage.setItem("pf_name", n); } catch { /* ignore */ } }


// TV resume (items 9/7, JS47): remember this TV's room so a reconnect returns to it; /tv?room=CODE opens that room.
function tvResume(): { room?: string; watch?: boolean } {
  try {
    const q = (new URLSearchParams(location.search).get("room") || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
    if (q) return { room: q, watch: true };
    const saved = sessionStorage.getItem("pf_tv_room") || "";
    return saved ? { room: saved } : {};
  } catch { return {}; }
}
function tvRemember(code: string) {
  try { if (location.pathname === "/tv" && code) sessionStorage.setItem("pf_tv_room", code); } catch { /* */ }
}

export type Hello = { mode: "solo" | "create" | "join" | "tv" | "hand"; room?: string; name?: string; bots?: number; pubBots?: number };

let banterId = 1;
export function usePoker(hello: Hello | null) {
  const [state, setState] = useState<TableState | null>(null);
  const [room, setRoom] = useState<RoomMeta | null>(null);
  const [chat, setChat] = useState<ChatMsg[]>([]);
  const [banter, setBanter] = useState<Banter[]>([]);
  const [emojis, setEmojis] = useState<Record<number, EmojiPop[]>>({});
  const [error, setError] = useState<string | null>(null);
  const [fatal, setFatal] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  const prev = useRef<TableState | null>(null);
  const joinedCode = useRef<string | null>(null);
  const lastRx = useRef(Date.now());

  // v1.7 voice-lap spacing: lines are QUEUED and shown one at a time (each ~3.4s + a short gap), so two
  // characters never talk over each other and bubbles never stack. Stale lines (>9s old) are dropped, queue capped at 3.
  const queue = useRef<{ b: Omit<Banter, "id">; at: number }[]>([]);
  const busyUntil = useRef(0);
  const pumpTimer = useRef<number | undefined>(undefined);
  const pump = useCallback(() => {
    pumpTimer.current = undefined;
    const now = Date.now();
    if (now < busyUntil.current) { pumpTimer.current = window.setTimeout(pump, busyUntil.current - now + 20); return; }
    while (queue.current.length && now - queue.current[0].at > 9000) queue.current.shift();
    const next = queue.current.shift();
    if (!next) return;
    const id = banterId++;
    setBanter((x) => [...x.filter((y) => y.botKey !== next.b.botKey || !!y.avatar !== !!next.b.avatar), { ...next.b, id }].slice(-2));
    busyUntil.current = now + (next.b.holdMs ? next.b.holdMs + 600 : 5000); // v1.8b speech bubbles hold longer (was 3900)
    setTimeout(() => setBanter((x) => x.filter((y) => y.id !== id)), next.b.holdMs ? next.b.holdMs + 200 : 4500);
    pumpTimer.current = window.setTimeout(pump, next.b.holdMs ? next.b.holdMs + 500 : 3920);
  }, []);
  const addBubble = useCallback((b: Omit<Banter, "id">) => {
    queue.current.push({ b, at: Date.now() });
    if (queue.current.length > 3) queue.current.splice(0, queue.current.length - 3);
    if (pumpTimer.current === undefined) pump();
  }, [pump]);
  useEffect(() => () => { clearTimeout(pumpTimer.current); }, []);

  useEffect(() => {
    if (!hello) return;
    let closed = false; let retry: number | undefined;
    const connect = () => {
      const ws = new WebSocket((location.protocol === "https:" ? "wss://" : "ws://") + location.host + "/ws/poker");
      wsRef.current = ws;
      ws.onopen = () => {
        lastRx.current = Date.now();
        setConnected(true);
        // after a reconnect re-join the same room instead of creating a new one
        const h = joinedCode.current && hello.mode !== "tv" ? { mode: "join", room: joinedCode.current, name: hello.name } : hello;
        ws.send(JSON.stringify({ t: "hello", playerId: playerId(), ...h, ...(hello.mode === "tv" ? tvResume() : {}) }));
      };
      ws.onmessage = (ev) => {
        lastRx.current = Date.now();
        let m: any;
        try { m = JSON.parse(ev.data); } catch { return; }
        if (m.t === "welcome") { joinedCode.current = m.room; tvRemember(m.room); if (m.chat) setChat(m.chat); }
        else if (m.t === "pong") { /* keepalive reply */ }
        else if (m.t === "state") {
          // Apply the table state FIRST so a sound/voice glitch can never freeze the game on screen.
          const before = prev.current;
          prev.current = m.state;
          setState(m.state);
          setRoom(m.room);
          try { voiceSlots.newHand(m.state.handNo); } catch (e) { console.warn("voice slot skipped", e); }
          try { diffSounds(before, m.state); } catch (e) { console.warn("sound cue skipped", e); }
          try { parodyVoices.onState(m.state); } catch { /* additions layer never breaks the table */ }
          try { aoaSetMusicInterval(m.state && m.state.phase); } catch { /* music gate never breaks the table */ }
        }
        else if (m.t === "chat") { setChat((c) => [...c.slice(-40), m]); if (m.emote) sfx.pop(); }
        else if (m.t === "emojiSeat") { setEmojis((e) => ({ ...e, [m.seat]: m.items })); const ids = (m.items as EmojiPop[]).map((x) => x.id); setTimeout(() => setEmojis((e) => ({ ...e, [m.seat]: (e[m.seat] || []).filter((x) => !ids.includes(x.id) || Date.now() - x.at < 3900) })), 4050); }
        else if (m.t === "emojiClear") { setEmojis({}); }
        else if (m.t === "banter") { addBubble({ botKey: m.botKey, name: m.name, avatar: m.avatar, text: m.text, kind: m.kind, holdMs: m.holdMs }); }
        else if (m.t === "fx") {
          const line = voiceSlots.trigger(m.kind, m.botKey || "human", m.name);
          if (line) addBubble({ botKey: m.botKey || "human", name: m.name, avatar: "", text: line, kind: m.kind });
          if (m.kind === "allin") sfx.allIn(); else if (m.kind === "monster") sfx.fanfare(); else if (m.kind === "bustOut") sfx.bust();
          // OLL-340 light voice sprinkle (Old Bo / Karen) on big moments; >= 14 s apart, shuffle-bag, mute-aware.
          voiceSprinkle.sprinkle({ isMuted: () => !sfx.s.sfxOn || sfx.s.volume <= 0.001, getVolume: () => sfx.s.volume, prefer: m.kind === "bustOut" || m.kind === "badBeat" ? (m.botKey === "oldbo" ? "oldbo" : "karen") : m.botKey, chance: 0.6 });
        }
        else if (m.t === "error") { if (m.fatal) setFatal(m.error); else { setError(m.error); setTimeout(() => setError(null), 3000); } }
      };
      ws.onclose = () => { setConnected(false); if (!closed && !fatalRef.current) retry = window.setTimeout(connect, 1500); };
    };
    const fatalRef = { current: false };
    connect();
    // Keepalive: ping every 5s; if nothing at all arrives for 14s the link is dead (e.g. a tunnel/iPhone
    // drop that never fired "close") -> close it so onclose reconnects and re-joins the same room.
    const beat = window.setInterval(() => {
      const ws = wsRef.current;
      if (!ws || ws.readyState !== 1) return;
      if (Date.now() - lastRx.current > 14000) { try { ws.close(); } catch { /* ignore */ } return; }
      try { ws.send(JSON.stringify({ t: "ping" })); } catch { /* ignore */ }
    }, 5000);
    const wake = () => {
      if (document.visibilityState !== "visible") return;
      const ws = wsRef.current;
      if (!ws || ws.readyState !== 1) return;
      if (Date.now() - lastRx.current > 8000) { try { ws.close(); } catch { /* ignore */ } }
      else { try { ws.send(JSON.stringify({ t: "ping" })); } catch { /* ignore */ } }
    };
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("online", wake);
    return () => { closed = true; clearTimeout(retry); clearInterval(beat); document.removeEventListener("visibilitychange", wake); window.removeEventListener("online", wake); wsRef.current?.close(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hello && JSON.stringify(hello)]);

  const send = useCallback((m: Record<string, unknown>) => { const ws = wsRef.current; if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); }, []);
  return { state, room, chat, banter, emojis, error, fatal, connected, send };
}

const pfWinStreaks = new Map<string, number>();

function showPfHotStreak(name: string, count: number) {
  if (typeof document === "undefined") return;
  let el = document.getElementById("aoa-hot-streak");
  if (!el) {
    el = document.createElement("div");
    el.id = "aoa-hot-streak";
    el.setAttribute("data-testid", "hot-streak-badge");
    el.style.cssText = "position:fixed;top:60px;left:50%;transform:translateX(-50%);z-index:10080;background:linear-gradient(135deg,#ff7a18,#ffd54f);color:#1a1004;font:800 14px/1.1 system-ui,sans-serif;padding:7px 14px;border-radius:999px;box-shadow:0 6px 20px rgba(0,0,0,.45);border:2px solid #fff3c4;pointer-events:none;transition:opacity .3s";
    document.body.appendChild(el);
  }
  el.textContent = `🔥 Hot Streak! ${name} ×${count}`;
  el.style.opacity = "1";
  clearTimeout((el as any)._t);
  (el as any)._t = setTimeout(() => { if (el) el.style.opacity = "0"; }, 2600);
}

function diffSounds(a: TableState | null, b: TableState) {
  if (!a || a.handNo !== b.handNo) {
    if (a && a.handNo !== b.handNo) aoa.playRoundSweep();
    if (b.phase === "preflop") { sfx.deal(Math.min(6, b.seats.filter((s) => s?.inHand).length) * 2); sfx.saloonDealSting(b.handNo); if (b.sbSeat >= 0 || b.bbSeat >= 0) sfx.caneTap(); }
    if (!a && b.phase !== "waiting") aoa.playTokenDrop();
    return;
  }
  if (b.board.length > a.board.length) sfx.deal(b.board.length - a.board.length);
  b.seats.forEach((s, i) => {
    const o = a.seats[i];
    if (!s || !o || s.lastAction === o.lastAction || !s.lastAction) return;
    const act = s.lastAction;
    if (act.startsWith("CHECK")) sfx.knock();
    else if (act.startsWith("FOLD")) sfx.fold();
    else if (act.startsWith("ALL-IN")) { sfx.chips(4); }
    else if (/^(CALL|BET|RAISE)/.test(act)) sfx.chips(act.startsWith("CALL") ? 2 : 3);
    if (/^(CALL|BET|RAISE|ALL-IN)/.test(act)) aoa.playCoinClink(2);
  });
  if (b.phase === "showdown" && a.phase !== "showdown") {
    const bigPot = b.pot >= b.bigBlind * 12 || !!b.summary?.showdown || !!b.summary?.events?.some((e) => e.kind === "allin");
    const winners = b.summary?.winners || [];
    const winnerNames = new Set(winners.map((w: any) => w.name).filter(Boolean));
    for (const s of b.seats) {
      if (!s) continue;
      if (winnerNames.has(s.name)) {
        const next = (pfWinStreaks.get(s.name) || 0) + 1;
        pfWinStreaks.set(s.name, next);
        if (next >= 2) showPfHotStreak(s.name, next);
      } else {
        pfWinStreaks.set(s.name, 0);
      }
    }
    sfx.saloonWin(bigPot);
    if (winners.length) {
      if (bigPot) aoaStinger((a) => a.playPair("jackpot", "football", { gain: 0.32, gain2: 0.28 })); // big pot / all-in / showdown win
      else aoaStinger((a) => a.playAlternate("pfWin", "tennis", "bell", { gain: 0.28 })); // regular pot win
      if (bigPot) aoa.playJackpot(); // big pot / All-In win: bell + siren whoop + till ka-ching + coin trough
      else { aoa.playCashDrawer(); aoa.playCoinClink(3); } // vintage pub till "ka-ching!" on every regular win
    }
  }
  if (b.legal && !a.legal) sfx.yourTurn();
}

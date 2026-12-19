import { useEffect, useRef, useState, useCallback } from "react";
import type { TableState, RoomMeta, ChatMsg, Banter, EmojiPop } from "./types";
import { sfx } from "../audio/sfx";
import { aoa } from "../audio/aoa";
import { voiceSlots } from "../audio/voiceSlots";

export function playerId(): string {
  try {
    let id = localStorage.getItem("pf_player_id");
    if (!id) { id = (crypto as any).randomUUID ? crypto.randomUUID() : "p" + Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem("pf_player_id", id); }
    return id;
  } catch { return "p" + Math.random().toString(36).slice(2) + Date.now().toString(36); }
}
export function savedName(): string { try { return localStorage.getItem("pf_name") || ""; } catch { return ""; } }
export function saveName(n: string) { try { localStorage.setItem("pf_name", n); } catch { /* ignore */ } }

export type Hello = { mode: "solo" | "create" | "join" | "tv" | "hand"; room?: string; name?: string; bots?: number };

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
    busyUntil.current = now + 5000; // v1.8b speech bubbles hold longer (was 3900)
    setTimeout(() => setBanter((x) => x.filter((y) => y.id !== id)), 4500);
    pumpTimer.current = window.setTimeout(pump, 3920);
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
        setConnected(true);
        // after a reconnect re-join the same room instead of creating a new one
        const h = joinedCode.current && hello.mode !== "tv" ? { mode: "join", room: joinedCode.current, name: hello.name } : hello;
        ws.send(JSON.stringify({ t: "hello", playerId: playerId(), ...h }));
      };
      ws.onmessage = (ev) => {
        const m = JSON.parse(ev.data);
        if (m.t === "welcome") { joinedCode.current = m.room; if (m.chat) setChat(m.chat); }
        else if (m.t === "state") { voiceSlots.newHand(m.state.handNo); diffSounds(prev.current, m.state); prev.current = m.state; setState(m.state); setRoom(m.room); }
        else if (m.t === "chat") { setChat((c) => [...c.slice(-40), m]); if (m.emote) sfx.pop(); }
        else if (m.t === "emojiSeat") { setEmojis((e) => ({ ...e, [m.seat]: m.items })); const ids = (m.items as EmojiPop[]).map((x) => x.id); setTimeout(() => setEmojis((e) => ({ ...e, [m.seat]: (e[m.seat] || []).filter((x) => !ids.includes(x.id) || Date.now() - x.at < 3900) })), 4050); }
        else if (m.t === "emojiClear") { setEmojis({}); }
        else if (m.t === "banter") { addBubble({ botKey: m.botKey, name: m.name, avatar: m.avatar, text: m.text, kind: m.kind }); }
        else if (m.t === "fx") {
          const line = voiceSlots.trigger(m.kind, m.botKey || "human", m.name);
          if (line) addBubble({ botKey: m.botKey || "human", name: m.name, avatar: "", text: line, kind: m.kind });
          if (m.kind === "allin") sfx.allIn(); else if (m.kind === "monster") sfx.fanfare(); else if (m.kind === "bustOut") sfx.bust();
        }
        else if (m.t === "error") { if (m.fatal) setFatal(m.error); else { setError(m.error); setTimeout(() => setError(null), 3000); } }
      };
      ws.onclose = () => { setConnected(false); if (!closed && !fatalRef.current) retry = window.setTimeout(connect, 1500); };
    };
    const fatalRef = { current: false };
    connect();
    return () => { closed = true; clearTimeout(retry); wsRef.current?.close(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hello && JSON.stringify(hello)]);

  const send = useCallback((m: Record<string, unknown>) => { const ws = wsRef.current; if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); }, []);
  return { state, room, chat, banter, emojis, error, fatal, connected, send };
}

function diffSounds(a: TableState | null, b: TableState) {
  if (!a || a.handNo !== b.handNo) { if (b.phase === "preflop") { sfx.deal(Math.min(6, b.seats.filter((s) => s?.inHand).length) * 2); sfx.saloonDealSting(b.handNo); if (b.sbSeat >= 0 || b.bbSeat >= 0) sfx.caneTap(); }
    if (!a && b.phase !== "waiting") aoa.playTokenDrop(); // brass token drop when you sit down / join the table
    return; }
  if (b.board.length > a.board.length) sfx.deal(b.board.length - a.board.length);
  b.seats.forEach((s, i) => {
    const o = a.seats[i];
    if (!s || !o || s.lastAction === o.lastAction || !s.lastAction) return;
    const act = s.lastAction;
    if (act.startsWith("CHECK")) sfx.knock();
    else if (act.startsWith("FOLD")) sfx.fold();
    else if (act.startsWith("ALL-IN")) { /* stinger comes from fx */ sfx.chips(4); }
    else if (/^(CALL|BET|RAISE)/.test(act)) sfx.chips(act.startsWith("CALL") ? 2 : 3);
    if (/^(CALL|BET|RAISE|ALL-IN)/.test(act)) aoa.playCoinClink(2); // brass coin clinks on bets / calls
  });
  if (b.phase === "showdown" && a.phase !== "showdown") { const bigPot = b.pot >= b.bigBlind * 12 || !!b.summary?.showdown || !!b.summary?.events?.some((e) => e.kind === "allin"); sfx.saloonWin(bigPot); if (b.summary?.winners?.length !== 0) aoa.playCoinCascade(bigPot); } // coin cascade on the pot win
  if (b.legal && !a.legal) sfx.yourTurn();
}

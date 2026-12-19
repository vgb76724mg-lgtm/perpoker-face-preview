// v1.4/v1.4b — animated Acid Chip bet tosses: a bold chip stack + pill flies from the bidder's seat to the open felt near the POT,
// holds so everyone can read who put in how much (configurable via Fuse Board), then sweeps into the pot and disappears cleanly.
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import type { TableState } from "../lib/types";
import { detectBets, detectSweeps, betLabel, type BetKind } from "../lib/betFx";
import { BOT_STYLE, HUMAN_COLORS } from "../lib/bots";
import { sfx } from "../audio/sfx";

const FLIGHT_MS = 650;   // v1.8b ~25% smoother flight (was 520)
const END_SWEEP_MS = 500;
const SWEEP_MS = 940;   // street bets sliding into the pot
const MAX_LIVE = 8;

interface Toss { id: number; seat: number; name: string; color: string; amount: number; kind: BetKind | "sweep"; label: string; delay: number; holdMs: number; fromBet?: boolean }

export function seatColor(botKey: string | undefined, seat: number) { return (botKey && BOT_STYLE[botKey]?.color) || HUMAN_COLORS[seat % HUMAN_COLORS.length]; }

function chipColor(n: number) { return n >= 500 ? "#212121" : n >= 100 ? "#1565c0" : n >= 25 ? "#2e7d32" : "#c62828"; }

export function useChipTosses(s: TableState, onPotPulse: () => void, opts?: { enabled?: boolean; holdMs?: number }) {
  const enabled = opts?.enabled !== false;
  const holdMs = Math.max(800, Math.min(3000, opts?.holdMs ?? 1700));
  const prev = useRef<TableState | null>(null);
  const [tosses, setTosses] = useState<Toss[]>([]);
  const timers = useRef<number[]>([]);
  useEffect(() => {
    const a = prev.current; prev.current = s;
    const bets = detectBets(a, s);
    const sweeps = detectSweeps(a, s);
    if (!bets.length && !sweeps.length) return;
    if (!enabled) {
      if (bets.length) { onPotPulse(); sfx.chips(2); }
      return;
    }
    const tossTotal = FLIGHT_MS + holdMs + END_SWEEP_MS;
    const add: Toss[] = [];
    bets.forEach((b, i) => add.push({ id: b.id, seat: b.seat, name: b.name, color: seatColor(b.botKey, b.seat), amount: b.amount, kind: b.kind, label: betLabel(b), delay: i * 160, holdMs }));
    if (sweeps.length && !bets.length) sweeps.forEach((w, i) => add.push({ id: 1_000_000 + w.id, seat: w.seat, name: "", color: "#ffd54f", amount: w.amount, kind: "sweep", label: "", delay: i * 60, holdMs: 0, fromBet: true }));
    setTosses((t) => [...t, ...add].slice(-MAX_LIVE));
    for (const x of add) {
      const life = (x.kind === "sweep" ? SWEEP_MS : tossTotal) + x.delay;
      timers.current.push(window.setTimeout(() => setTosses((t) => t.filter((y) => y.id !== x.id)), life + 80));
      timers.current.push(window.setTimeout(() => { onPotPulse(); sfx.chips(x.kind === "allin" ? 4 : 2); }, life - (x.kind === "sweep" ? 80 : 260)));
    }
  }, [s, enabled, holdMs]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!enabled) setTosses([]); }, [enabled]);
  useEffect(() => () => { timers.current.forEach((t) => clearTimeout(t)); }, []);
  return tosses;
}

/** Computes a path in wrap pixels that arcs around the community cards and lands strictly inside the open felt, never covering seats or board cards. */
export function ChipTossLayer({ tosses, big, tall, pos, rot }: { tosses: Toss[]; big: boolean; tall?: boolean; pos: number[][]; rot: number }) {
  const ref = useRef<HTMLDivElement>(null);
  return (
    <div className={"chip-toss-layer" + (big ? " big" : "")} ref={ref} aria-hidden="true" data-testid="chip-toss-layer">
      {tosses.map((t) => <TossEl key={t.id} t={t} layer={ref} big={big} tall={!!tall} pos={pos} rot={rot} />)}
    </div>
  );
}

interface Box { l: number; r: number; t: number; b: number }
function hitsAny(cx: number, cy: number, ew: number, eh: number, boxes: Box[], pad = 4) {
  const l = cx - ew / 2 - pad, r = cx + ew / 2 + pad, t = cy - eh / 2 - pad, b = cy + eh / 2 + pad;
  return boxes.some((q) => l < q.r && r > q.l && t < q.b && b > q.t);
}

function TossEl({ t, layer, big, tall, pos, rot }: { t: Toss; layer: RefObject<HTMLDivElement | null>; big: boolean; tall: boolean; pos: number[][]; rot: number }) {
  const el = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const node = el.current, wrap = layer.current?.parentElement;
    if (!node || !wrap) return;
    const W = wrap.clientWidth, H = wrap.clientHeight;
    const board = wrap.querySelector<HTMLElement>('[data-testid="board"]');
    const pot = wrap.querySelector<HTMLElement>('[data-testid="pot"]');
    const wr = wrap.getBoundingClientRect();
    const k = (i: number) => (i - rot + 6) % 6;
    const [sx, sy] = pos[k(t.seat)];
    let x0 = (sx / 100) * W, y0 = (sy / 100) * H;
    if (t.fromBet) {
      const bet = wrap.querySelector<HTMLElement>('[data-bet-seat="' + t.seat + '"]');
      if (bet) { const r = bet.getBoundingClientRect(); x0 = r.left + r.width / 2 - wr.left; y0 = r.top + r.height / 2 - wr.top; }
    }
    let bx0 = W * 0.25, bx1 = W * 0.75, by0 = H * 0.42, by1 = H * 0.58;
    if (board) { const r = board.getBoundingClientRect(); bx0 = r.left - wr.left; bx1 = r.right - wr.left; by0 = r.top - wr.top; by1 = r.bottom - wr.top; }
    const bh = by1 - by0;
    const ew = node.offsetWidth || (tall ? 102 : 120), eh = node.offsetHeight || (tall ? 34 : 40);

    let px = W / 2, potTop = H * 0.2, potBottom = H * 0.27, potL = W * 0.4, potR = W * 0.6;
    if (pot) { const r = pot.getBoundingClientRect(); px = r.left + r.width / 2 - wr.left; potTop = r.top - wr.top; potBottom = r.bottom - wr.top; potL = r.left - wr.left; potR = r.right - wr.left; }
    const py = (potTop + potBottom) / 2;

    // Collect all seat card rects so the toss landing spot NEVER overlaps any nameplate
    const seatBoxes: Box[] = [...wrap.querySelectorAll<HTMLElement>('[data-testid^="seat-"] .seat-body, [data-testid^="seat-"] .seat-cards')].map((s) => {
      const r = s.getBoundingClientRect();
      return { l: r.left - wr.left, r: r.right - wr.left, t: r.top - wr.top, b: r.bottom - wr.top };
    });

    const side = t.id % 2 === 0 ? -1 : 1;
    const sideGap = big ? 10 : 6;
    const stack = Math.floor((t.id % 4) / 2);

    // Safe central open-felt band between the POT pill and the top of the community cards
    const bandTop = potBottom + 4;
    const bandBot = by0 - 4;
    const bandMidY = (bandTop + bandBot) / 2;
    const bandOk = bandBot - bandTop >= eh * 0.85;

    let tx = px;
    let ty = bandMidY;

    if (tall) {
      // Portrait mobile: ALWAYS land strictly inside the open central felt between POT and board, never crowding side seats
      ty = Math.min(by0 - eh / 2 - 5, Math.max(potBottom + eh / 2 + 1, bandMidY));
      // Slight horizontal stagger only if it stays 100% clear of all seats
      const stagger = side * Math.min(ew * 0.24, W * 0.08);
      if (!hitsAny(px + stagger, ty, ew, eh, seatBoxes, 6)) tx = px + stagger;
      else tx = px;
    } else {
      // Desktop / TV: prefer beside the POT, but fall back to the central band if a side seat is close
      const candX = side < 0 ? potL - sideGap - ew / 2 : potR + sideGap + ew / 2;
      const candY = py - stack * (eh * 0.15);
      const inBounds = candX - ew / 2 > W * 0.16 && candX + ew / 2 < W * 0.84;
      if (inBounds && !hitsAny(candX, candY, ew, eh, seatBoxes, 6) && candY + eh / 2 < by0 - 2) {
        tx = candX; ty = candY;
      } else if (bandOk) {
        tx = px + side * Math.min(ew * 0.45, W * 0.1);
        ty = Math.max(potBottom + eh / 2 + 2, Math.min(by0 - eh / 2 - 3, bandMidY));
        if (hitsAny(tx, ty, ew, eh, seatBoxes, 6)) tx = px;
      } else {
        tx = Math.max(W * 0.22 + ew / 2, Math.min(W * 0.78 - ew / 2, candX));
        ty = Math.min(by0 - eh / 2 - 3, candY);
      }
    }

    const frames: Keyframe[] = [];
    const P = (x: number, y: number, sc: number, op: number, off: number) => frames.push({ left: x + "px", top: y + "px", transform: "translate(-50%,-50%) scale(" + sc + ")", opacity: op, offset: off });
    const fromBottom = y0 > by1 - bh * 0.2;
    const fromSide = !fromBottom && y0 > by0 - bh * 0.1;
    if (t.kind === "sweep") {
      P(x0, y0, 1, 1, 0);
      if (fromBottom || fromSide) {
        const arcX = x0 < W / 2 ? Math.min(bx0 - ew * 0.54, W * 0.14) : Math.max(bx1 + ew * 0.54, W * 0.86);
        P(arcX, (by0 + by1) / 2, 0.95, 1, 0.45);
        P(arcX, by0 - eh * 0.55, 0.9, 1, 0.7);
      }
      P(px, py, 0.4, 0, 1);
      node.animate(frames, { duration: SWEEP_MS, delay: t.delay, easing: "ease-in-out", fill: "both" });
      return;
    }

    const totalMs = FLIGHT_MS + t.holdMs + END_SWEEP_MS;
    const land = FLIGHT_MS / totalMs;
    const holdEnd = (FLIGHT_MS + t.holdMs) / totalMs;

    const sx0 = x0 + (px - x0) * 0.32, sy0 = y0 + (py - y0) * 0.32;
    P(sx0, sy0, 0.55, 0, 0);
    P(sx0 + (tx - sx0) * 0.18, sy0 + (ty - sy0) * 0.18, 0.92, 0.65, land * 0.24);
    if (fromBottom || fromSide) {
      const arcX = x0 <= W / 2 ? Math.min(bx0 - ew * 0.62, W * 0.1) : Math.max(bx1 + ew * 0.62, W * 0.9);
      if (fromBottom) P(arcX, by1 + eh * 0.58, 1.02, 1, land * 0.45);
      P(arcX, (by0 + by1) / 2, tall ? 0.7 : 1.02, tall ? 0.65 : 1, land * 0.65);
      P(arcX, by0 - eh * 0.62, 1.0, 1, land * 0.84);
    }
    P(tx, ty, 1, 1, land);
    P(tx, ty, 1.04, 1, Math.min(holdEnd - 0.02, land + 0.03));
    P(tx, ty, 1, 1, holdEnd);
    P(px, py, 0.42, 0, 1);
    node.animate(frames, { duration: totalMs, delay: t.delay, easing: "ease-out", fill: "both" });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const chips = Math.min(5, Math.max(2, Math.ceil(Math.log10(t.amount + 1))));
  return (
    <div ref={el} className={"chip-toss k-" + t.kind} style={{ ["--seat-col" as any]: t.color }} data-testid={t.kind === "sweep" ? "street-sweep" : "chip-toss"} data-seat={t.seat} data-amount={t.amount}>
      <div className="toss-chips">{Array.from({ length: chips }).map((_, i) => <span key={i} className="chip" style={{ background: chipColor(t.amount), bottom: i * (big ? 4 : 3) }} />)}</div>
      {t.kind !== "sweep" && <div className="toss-pill"><span className="toss-name">{t.name}</span><span className="toss-amt">{t.label}</span></div>}
    </div>
  );
}

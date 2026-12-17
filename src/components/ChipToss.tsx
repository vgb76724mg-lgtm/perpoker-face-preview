// v1.4 — animated Acid Chip bet tosses: a bold chip stack + pill flies from the bidder's seat to the centre pot,
// settles so everyone can read who put in how much, then sweeps into the pot and disappears (DOM cleaned up).
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import type { TableState } from "../lib/types";
import { detectBets, detectSweeps, betLabel, type BetKind } from "../lib/betFx";
import { BOT_STYLE, HUMAN_COLORS } from "../lib/bots";
import { sfx } from "../audio/sfx";

const TOSS_MS = 2150;   // ~520ms flight + ~1,230ms readable hold + ~400ms sweep into the pot
const SWEEP_MS = 750;   // street bets sliding into the pot
const MAX_LIVE = 8;

interface Toss { id: number; seat: number; name: string; color: string; amount: number; kind: BetKind | "sweep"; label: string; delay: number; fromBet?: boolean }

export function seatColor(botKey: string | undefined, seat: number) { return (botKey && BOT_STYLE[botKey]?.color) || HUMAN_COLORS[seat % HUMAN_COLORS.length]; }

function chipColor(n: number) { return n >= 500 ? "#212121" : n >= 100 ? "#1565c0" : n >= 25 ? "#2e7d32" : "#c62828"; }

export function useChipTosses(s: TableState, onPotPulse: () => void) {
  const prev = useRef<TableState | null>(null);
  const [tosses, setTosses] = useState<Toss[]>([]);
  const timers = useRef<number[]>([]);
  useEffect(() => {
    const a = prev.current; prev.current = s;
    const bets = detectBets(a, s);
    const sweeps = detectSweeps(a, s);
    if (!bets.length && !sweeps.length) return;
    const add: Toss[] = [];
    bets.forEach((b, i) => add.push({ id: b.id, seat: b.seat, name: b.name, color: seatColor(b.botKey, b.seat), amount: b.amount, kind: b.kind, label: betLabel(b), delay: i * 160 }));
    if (sweeps.length && !bets.length) sweeps.forEach((w, i) => add.push({ id: 1_000_000 + w.id, seat: w.seat, name: "", color: "#ffd54f", amount: w.amount, kind: "sweep", label: "", delay: i * 60, fromBet: true }));
    setTosses((t) => [...t, ...add].slice(-MAX_LIVE));
    for (const x of add) {
      const life = (x.kind === "sweep" ? SWEEP_MS : TOSS_MS) + x.delay;
      timers.current.push(window.setTimeout(() => setTosses((t) => t.filter((y) => y.id !== x.id)), life + 80));
      timers.current.push(window.setTimeout(() => { onPotPulse(); sfx.chips(x.kind === "allin" ? 4 : 2); }, life - (x.kind === "sweep" ? 80 : 260)));
    }
  }, [s]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { timers.current.forEach((t) => clearTimeout(t)); }, []);
  return tosses;
}

/** Computes a path in wrap pixels that arcs around the community cards, never crossing them. */
export function ChipTossLayer({ tosses, big, pos, rot }: { tosses: Toss[]; big: boolean; pos: number[][]; rot: number }) {
  const ref = useRef<HTMLDivElement>(null);
  return (
    <div className={"chip-toss-layer" + (big ? " big" : "")} ref={ref} aria-hidden="true" data-testid="chip-toss-layer">
      {tosses.map((t) => <TossEl key={t.id} t={t} layer={ref} big={big} pos={pos} rot={rot} />)}
    </div>
  );
}

function TossEl({ t, layer, big, pos, rot }: { t: Toss; layer: RefObject<HTMLDivElement | null>; big: boolean; pos: number[][]; rot: number }) {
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
    if (t.fromBet) { // street sweep starts from that seat's bet badge on the felt
      const bet = wrap.querySelector<HTMLElement>('[data-bet-seat="' + t.seat + '"]');
      if (bet) { const r = bet.getBoundingClientRect(); x0 = r.left + r.width / 2 - wr.left; y0 = r.top + r.height / 2 - wr.top; }
    }
    // landing spot: just under the POT pill, above the board
    let bx0 = W * 0.3, bx1 = W * 0.7, by0 = H * 0.38, by1 = H * 0.56;
    if (board) { const r = board.getBoundingClientRect(); bx0 = r.left - wr.left; bx1 = r.right - wr.left; by0 = r.top - wr.top; by1 = r.bottom - wr.top; }
    const bw = bx1 - bx0, bh = by1 - by0;
    const ew = node.offsetWidth || 120, eh = node.offsetHeight || 40;
    // landing zone: the clear band between the POT pill and the top of the board, so tosses never cover community cards
    // Landing: level with the POT pill, just to its LEFT or RIGHT — the band under the pot is too shallow for a bold pill,
    // and on the TV the board's top edge sits right under the pot. Beside the pot is clear of the board on every layout.
    let px = W / 2, potTop = H * 0.2, potBottom = H * 0.26, potL = W * 0.42, potR = W * 0.58;
    if (pot) { const r = pot.getBoundingClientRect(); px = r.left + r.width / 2 - wr.left; potTop = r.top - wr.top; potBottom = r.bottom - wr.top; potL = r.left - wr.left; potR = r.right - wr.left; }
    const py = (potTop + potBottom) / 2;
    const sideGap = (big ? 10 : 6);
    const laneGap = eh + 3;
    // spread simultaneous tosses sideways along the gap between pot and board
    // up to 3 side-by-side lanes across the band (never stacked down onto the board)
    const side = t.id % 2 === 0 ? -1 : 1;
    const stack = Math.floor((t.id % 4) / 2); // second toss on the same side sits a touch higher
    const tx = side < 0 ? potL - sideGap - ew / 2 : potR + sideGap + ew / 2;
    const ty = py - stack * (eh * 0.15);
    void px;
    void laneGap;
    const frames: Keyframe[] = [];
    const P = (x: number, y: number, sc: number, op: number, off: number) => frames.push({ left: x + "px", top: y + "px", transform: "translate(-50%,-50%) scale(" + sc + ")", opacity: op, offset: off });
    const fromBottom = y0 > by1 - bh * 0.2;
    const fromSide = !fromBottom && y0 > by0 - bh * 0.1;
    if (t.kind === "sweep") {
      P(x0, y0, 1, 1, 0);
      if (fromBottom || fromSide) { const side = x0 < W / 2 ? bx0 - ew * 0.55 : bx1 + ew * 0.55; P(side, (by0 + by1) / 2, 0.95, 1, 0.45); P(side, by0 - eh * 0.6, 0.9, 1, 0.7); }
      P(px, py - (big ? 22 : 14), 0.4, 0, 1);
      node.animate(frames, { duration: SWEEP_MS, delay: t.delay, easing: "ease-in-out", fill: "both" });
      return;
    }
    P(x0, y0, 0.55, 0, 0);
    P(x0 + (tx - x0) * 0.12, y0 + (ty - y0) * 0.12, 1.08, 1, 0.05);
    if (fromBottom || fromSide) { // arc around the board on the seat's side, clear of the cards by the toss's own width
      const side = x0 <= W / 2 ? bx0 - ew * 0.55 : bx1 + ew * 0.55;
      if (fromBottom) P(side, by1 + eh * 0.4, 1.05, 1, 0.1);
      P(side, (by0 + by1) / 2, 1.05, 1, 0.15);
      P(side, by0 - eh * 0.6, 1.02, 1, 0.2);
    }
    const land = 0.25;
    P(tx, ty, 1, 1, land);
    P(tx, ty, 1.04, 1, land + 0.03);
    P(tx, ty, 1, 1, 0.81);          // readable hold (~1.2s)
    P(px, py - (big ? 24 : 15), 0.42, 0, 1); // sweep into the pot
    node.animate(frames, { duration: TOSS_MS, delay: t.delay, easing: "ease-out", fill: "both" });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const n = Math.min(5, Math.max(1, Math.ceil(Math.log10(t.amount + 1))));
  return (
    <div ref={el} className={"chip-toss k-" + t.kind} data-testid={t.kind === "sweep" ? "street-sweep" : "chip-toss"} data-seat={t.seat} data-amount={t.amount} style={{ ["--accent" as any]: t.color, opacity: 0 }}>
      <div className="toss-chips">{Array.from({ length: n }).map((_, i) => <span key={i} className="chip" style={{ background: chipColor(t.amount), bottom: i * (big ? 5 : 3.5) }} />)}</div>
      {t.kind !== "sweep" && <div className="toss-pill"><span className="toss-name">{t.name}</span><span className="toss-amt">{t.label}</span></div>}
    </div>
  );
}

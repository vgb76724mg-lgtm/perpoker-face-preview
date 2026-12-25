import type { TableState, Banter, EmojiPop } from "../lib/types";
import { PlayingCard } from "./Card";
import { Avatar } from "./Avatar";
import { FeltDecor, RailPins } from "./Decor";
import { useLayoutEffect, useRef, useState } from "react";
import { useChipTosses, ChipTossLayer } from "./ChipToss";
import { useFuseBoard } from "./FuseBoard";
import type { SeatSpread } from "../lib/fuseBoard";
import { actionPill, blindKitSeats } from "../lib/actionPill";
import { BlindKit } from "./BlindKit";
import { showdownFx, winnerCallouts, winnerPill } from "../lib/showdownFx";
import { SeatChipStack } from "../additions/chipStacks";

const POS_WIDE: Record<SeatSpread, number[][]> = {
  compact: [[50, 84], [12, 63], [16, 19], [50, 6], [84, 19], [88, 63]],
  roomy:   [[50, 88], [8, 65],  [12, 16], [50, 4], [88, 16], [92, 65]],
  wide:    [[50, 91], [6, 68],  [10, 13], [50, 2], [90, 13], [94, 68]],
};
const POS_TALL: Record<SeatSpread, number[][]> = {
  compact: [[50, 88], [15, 69], [15, 29], [50, 9], [85, 29], [85, 69]],
  roomy:   [[50, 92], [11, 73], [11, 23], [50, 6], [89, 23], [89, 73]],
  wide:    [[50, 95], [9, 76],  [9, 20],  [50, 4], [91, 20], [91, 76]],
};
const POS_TV: Record<SeatSpread, number[][]> = {
  compact: [[50, 84], [12, 63], [16, 23], [50, 11], [84, 23], [88, 63]],
  roomy:   [[50, 87], [9, 65],  [13, 20], [50, 9],  [87, 20], [91, 65]],
  wide:    [[50, 90], [7, 67],  [11, 17], [50, 7],  [89, 17], [93, 67]],
};

function chipColor(n: number) { return n >= 500 ? "#212121" : n >= 100 ? "#1565c0" : n >= 25 ? "#2e7d32" : "#c62828"; }
export function ChipStack({ amount, big = false }: { amount: number; big?: boolean }) {
  const n = Math.min(5, Math.max(1, Math.ceil(Math.log10(amount + 1))));
  return (
    <div className={"chipstack" + (big ? " big" : "")}>
      <div className="chips">{Array.from({ length: n }).map((_, i) => <span key={i} className="chip" style={{ background: chipColor(amount), bottom: i * (big ? 4 : 3) }} />)}</div>
      <span className="chipamt">{amount.toLocaleString()}</span>
    </div>
  );
}

export function PokerTableView({ s, heroSeat = -1, big = false, banter = [], showHeroCards = true, emojis = {}, onPeek, heroBlind = false, onHeroUnblind }: { s: TableState; heroSeat?: number; big?: boolean; banter?: Banter[]; showHeroCards?: boolean; emojis?: Record<number, EmojiPop[]>; onPeek?: () => void; heroBlind?: boolean; onHeroUnblind?: () => void }) {
  const fuse = useFuseBoard();
  const rot = heroSeat >= 0 ? heroSeat : 0;
  const tall = !big && typeof window !== "undefined" && window.innerWidth < 600;
  const POS = (tall ? POS_TALL : big ? POS_TV : POS_WIDE)[fuse.seatSpread];
  // Phone portrait: keep the top seat (and its badges above it) fully below the header.
  const narrowPhone = tall && typeof window !== "undefined" && window.innerWidth <= 520;
  const seatY = (k: number, y: number) => (narrowPhone && k === 3 ? Math.max(y, 17) : y);
  // Showdown spotlight: winning seats + the exact 5 cards of the winning hand(s) (same data on /play, /tv and multiplayer).
  const fx = showdownFx(s);
  const winners = fx.winners;
  const bestCards = fx.best;
  const dimLosers = fx.hasBest;
  const cw = big ? 92 : tall ? 38 : 46;
  // v1.4/v1.4b chip tosses + pot pulse (respecting Fuse Board holdMs & ON/OFF)
  const [potPulse, setPotPulse] = useState(0);
  const kitSeats = new Set(blindKitSeats(s));
  // v1.8d: during the street pause every placed bet pill glides into the centre and gathers in the open felt between the POT and the board.
  const wrapRef = useRef<HTMLDivElement>(null);
  const [, setRakeTick] = useState(0);
  useLayoutEffect(() => {
    const wrap = wrapRef.current; if (!wrap) return;
    const bets = [...wrap.querySelectorAll<HTMLElement>(".bet")];
    if (!s.streetHeld) { bets.forEach((b) => { b.style.removeProperty("--rx"); b.style.removeProperty("--ry"); }); return; }
    const wr = wrap.getBoundingClientRect();
    const pot = wrap.querySelector<HTMLElement>('[data-testid="pot"]')?.getBoundingClientRect();
    const board = wrap.querySelector<HTMLElement>('[data-testid="board"]')?.getBoundingClientRect();
    const n = bets.length; if (!n) return;
    const eh = bets[0].offsetHeight || 30, ew = Math.max(...bets.map((b) => b.offsetWidth || 50));
    const top = pot ? pot.bottom - wr.top + 6 : wr.height * 0.28;
    const bot = board ? board.top - wr.top - 6 : wr.height * 0.45;
    const gap = 6;
    const perRow = Math.max(1, Math.min(n, Math.floor((wr.width * 0.8 + gap) / (ew + gap))));
    const rows = Math.ceil(n / perRow);
    const blockH = rows * eh + (rows - 1) * gap;
    const startY = Math.max(top, Math.min(bot - blockH, (top + bot) / 2 - blockH / 2));
    bets.forEach((b, j) => {
      const row = Math.floor(j / perRow), col = j % perRow;
      const inRow = Math.min(perRow, n - row * perRow);
      const rowW = inRow * ew + (inRow - 1) * gap;
      const x = wr.width / 2 - rowW / 2 + col * (ew + gap) + ew / 2;
      const y = startY + row * (eh + gap) + eh / 2;
      b.style.setProperty("--rx", ((x / wr.width) * 100).toFixed(2) + "%");
      b.style.setProperty("--ry", ((y / wr.height) * 100).toFixed(2) + "%");
    });
  });
  useLayoutEffect(() => { const f = () => setRakeTick((n) => n + 1); window.addEventListener("resize", f); return () => window.removeEventListener("resize", f); }, []);
  const tosses = useChipTosses(s, () => { setPotPulse((n) => n + 1); }, { enabled: fuse.chipTossesOn, holdMs: fuse.tossHoldMs });
  return (
    <div ref={wrapRef} className={"felt-wrap" + (big ? " big" : "")} data-testid="poker-table" data-spread={fuse.seatSpread}>
      <div className="felt">
        <div className="felt-inner" />
        <FeltDecor big={big} />
        <RailPins big={big} />
        <div className="board" data-testid="board">
          {[0, 1, 2, 3, 4].map((i) => s.board[i] ? <PlayingCard key={i + s.board[i]} card={s.board[i]} w={cw} className="deal-in" highlight={bestCards.has(s.board[i])} dim={dimLosers && !bestCards.has(s.board[i])} /> : <div key={i} className="card-slot" style={{ width: cw, height: cw * 1.4 }} />)}
        </div>
        <div className={"pot" + (potPulse ? " pot-pulse" : "")} key={"pot" + potPulse} data-testid="pot">POT <b>{s.pot.toLocaleString()}</b>{s.phase !== "waiting" && <span className="blinds"> · Blinds {s.smallBlind}/{s.bigBlind}</span>}</div>
        {s.phase === "showdown" && s.summary && (
          <div className={"result-banner winner-callout" + (dimLosers ? " below-board" : "")} data-testid="result-banner">
            {winnerCallouts(s, heroSeat).map((line, j) => <div key={j}><b>{line}</b></div>)}
          </div>
        )}
        {s.phase === "waiting" && <div className="result-banner waiting">Waiting for the deal…</div>}
      </div>
      {s.seats.map((p, i) => {
        if (!p) return <div key={i} className="seat empty" style={{ left: POS[(i - rot + 6) % 6][0] + "%", top: seatY((i - rot + 6) % 6, POS[(i - rot + 6) % 6][1]) + "%" }}><div className="empty-seat">Empty seat</div></div>;
        const k = (i - rot + 6) % 6; const [x, y] = POS[k];
        const active = s.toAct === i; const isHero = i === heroSeat;
        const pill = actionPill(p.lastAction);
        const bub = banter.filter((b) => b.botKey === p.botKey && p.isBot && b.avatar).slice(-1)[0]; // v1.7: voice-slot (fx) lines float at the top only — no duplicate seat bubble
        // Street bets sit cleanly on an inner ellipse inside the felt, between the outward seats and the board.
        const cx = 50, cy = tall ? 50 : 46; let dx = x - cx, dy = y - cy;
        if (tall && Math.abs(dy) < 12 && Math.abs(dx) > 10) dy += dx < 0 ? 10 : -10;
        const rx = big ? 29 : tall ? 22 : 29, ry = big ? 23 : tall ? 23 : 24;
        const kk = 1 / Math.sqrt((dx / rx) ** 2 + (dy / ry) ** 2 || 1);
        const bx = cx + dx * kk, by = cy + dy * kk;
        // v1.8c: PLAYING BLIND cards are pushed slightly toward the centre of the felt until looked at / showdown.
        const heroLocalBlind = isHero && heroBlind && p.holeCount > 0 && s.phase !== "showdown";
        const pushedBlind = !!p.isBlind && p.inHand && !p.folded && p.holeCount > 0 && s.phase !== "showdown" && s.phase !== "waiting";
        const vx = 50 - x, vy = (tall ? 50 : 46) - y; const vlen = Math.hypot(vx, vy) || 1;
        const pushPx = big ? 26 : tall ? 14 : 18;
        const pushX = Math.round((vx / vlen) * pushPx * 10) / 10, pushY = Math.round((vy / vlen) * pushPx * 10) / 10;
        return (
          <div key={i}>
            <div className={"seat" + (k === 4 || k === 5 ? " seat-right" : "") + (active ? " to-act" : "") + (p.folded ? " folded" : "") + (winners.has(i) ? " winner" : "") + (fx.active && !winners.has(i) && p.inHand ? " showdown-loser" : "") + (isHero ? " hero" : "") + (p.busted ? " busted" : "") + (kitSeats.has(i) ? " on-blind" : "") + (k === 1 || k === 2 ? " side-l" : k === 4 || k === 5 ? " side-r" : k === 3 ? " side-t" : " side-b")} style={{ left: x + "%", top: seatY(k, y) + "%" }} data-testid={"seat-" + i}>
              <div className={"seat-cards" + (pushedBlind ? " blind-pushed" : "") + (isHero && p.isBlind && s.phase !== "showdown" && p.holeCount > 0 ? " blind-clickable" : "")}
                onClick={heroLocalBlind && onHeroUnblind ? onHeroUnblind : isHero && p.isBlind && s.phase !== "showdown" && onPeek ? onPeek : undefined}
                title={isHero && p.isBlind && s.phase !== "showdown" ? "Tap to look at your cards" : undefined}
                data-testid={isHero ? "hero-cards" : undefined}
                data-blind={isHero && p.isBlind && s.phase !== "showdown" ? "1" : "0"}
                data-pushed={pushedBlind ? "1" : "0"}
                style={pushedBlind ? { transform: `translate(${pushX}px, ${pushY}px)` } : undefined}>
                {p.hole.length === 2 && (showHeroCards || !isHero) && !(isHero && p.isBlind && s.phase !== "showdown") && !heroLocalBlind
                  ? p.hole.map((c) => <PlayingCard key={c} card={c} w={big ? 64 : isHero ? 48 : tall ? 34 : 38} className="deal-in" highlight={bestCards.has(c)} dim={dimLosers && !bestCards.has(c)} />)
                  : p.holeCount > 0 ? [0, 1].map((j) => <PlayingCard key={j} faceDown w={big ? 50 : isHero ? 46 : tall ? 28 : 32} />) : null}
                {isHero && p.isBlind && s.phase !== "showdown" && p.holeCount > 0 && <span className="peek-tap-tag">👀 Look</span>}
              </div>
              <div className="seat-plate">
              <div className="seat-body">
                <span className="avatar-wrap">
                  <Avatar botKey={p.botKey} name={p.name} seat={i} size={big ? 76 : isHero ? (tall ? 46 : 58) : (tall ? 40 : 50)} active={active} avatar={p.avatar} />
                  {kitSeats.has(i) && fuse.blindKitOn !== false && <BlindKit kind={s.sbSeat === i ? "sb" : s.bbSeat === i ? "bb" : "play"} />}
                </span>
                <div className="seat-info">
                  <div className="seat-name">{p.name}{!p.connected && !p.isBot ? " 📴" : ""}</div>
                  <div className="seat-stack">{!p.busted && <SeatChipStack amount={p.stack} size={big ? "lg" : isHero ? "md" : "sm"} hero={isHero} />}{p.busted ? "BUSTED" : p.stack.toLocaleString()}</div>
                </div>
                {s.dealer === i && <div className="puck" title="Dealer"><span className="puck-q" aria-hidden="true">Q</span><span className="puck-d">D</span></div>}
                {s.phase !== "waiting" && s.phase !== "showdown" && s.sbSeat === i && <div className="blind-tag">SB</div>}
                {s.phase !== "waiting" && s.phase !== "showdown" && s.bbSeat === i && <div className="blind-tag bb">BB</div>}
              </div>
              {(p.isBlind || heroLocalBlind) && p.inHand && !p.folded && s.phase !== "showdown" && <div className={"blind-pill" + (isHero ? " own" : "")} data-testid={"blind-badge-" + i}>🙈 BLIND</div>}
              {(p as any).waitingNext && <div className="angry-next" data-testid={"angry-next-" + i}>😠 Next hand</div>}
              {pill && <div key={p.lastAction} className={"action-badge " + pill.kind} data-testid={"action-" + i} data-kind={pill.kind}>{pill.label}</div>}
              {p.handName && s.phase === "showdown" && <div className="hand-name">{p.handName}</div>}
              {winners.has(i) && <div className="winner-pill" data-testid={"winner-pill-" + i}>{winnerPill(fx, i)}</div>}
              </div>
              {bub && <div className={"bubble" + (k === 3 ? " bubble-below" : "")} data-testid="bubble">{bub.text}</div>}
              {(emojis[i] || []).length > 0 && <div className="emoji-pops" data-testid={"emoji-pops-" + i}>{(emojis[i] || []).map((e) => <span key={e.id} className="emoji-pop" data-testid="emoji-pop">{e.emoji}</span>)}</div>}
              
            </div>
            {p.bet > 0 && <div className={"bet" + (s.streetHeld ? " raked" : "") + (k === 3 && tall && !s.streetHeld ? " bet-top" : "")} data-bet-seat={i} style={s.streetHeld ? { left: "var(--rx, 50%)", top: "var(--ry, 34%)" } : { left: bx + "%", top: by + "%" }}><ChipStack amount={p.bet} big={big} /></div>}
          </div>
        );
      })}
      <ChipTossLayer tosses={tosses} big={big} tall={tall} pos={POS} rot={rot} />
    </div>
  );
}

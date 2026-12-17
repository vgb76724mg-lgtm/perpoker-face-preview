// v1.4 /hand live bid ticker: shows what OTHER players just bid (public info only — never hole cards).
import { useEffect, useRef, useState } from "react";
import type { TableState } from "../lib/types";
import { detectBets, tickerText, type BetEvent } from "../lib/betFx";

const SHOW_MS = 3600;

export function BidTicker({ s }: { s: TableState }) {
  const prev = useRef<TableState | null>(null);
  const queue = useRef<BetEvent[]>([]);
  const [cur, setCur] = useState<BetEvent | null>(null);
  const busy = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  const next = () => {
    const e = queue.current.shift();
    if (!e) { busy.current = false; setCur(null); return; }
    busy.current = true; setCur(e);
    timer.current = window.setTimeout(next, e === queue.current[0] ? SHOW_MS : Math.min(SHOW_MS, queue.current.length > 1 ? 1800 : 2600));
  };
  useEffect(() => {
    const a = prev.current; prev.current = s;
    if (s.phase === "waiting" || (a && a.handNo !== s.handNo && s.phase !== "preflop")) { queue.current = []; }
    const bets = detectBets(a, s).filter((b) => b.seat !== s.youSeat);
    if (!bets.length) return;
    queue.current.push(...bets);
    if (queue.current.length > 6) queue.current.splice(0, queue.current.length - 6);
    if (!busy.current) next();
  }, [s]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <div className="bid-ticker" data-testid="bid-ticker" aria-live="polite">
      {cur && <div key={cur.id} className={"bid-callout k-" + cur.kind} data-testid="bid-callout" data-seat={cur.seat}>{tickerText(cur)}</div>}
    </div>
  );
}

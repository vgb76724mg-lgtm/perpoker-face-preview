import { useEffect, useState } from "react";
import type { Legal } from "../lib/types";
import { sfx } from "../audio/sfx";

export function ActionBar({ legal, send, big = false, onRaiseOpenChange }: { legal: Legal; send: (m: Record<string, unknown>) => void; big?: boolean; onRaiseOpenChange?: (open: boolean) => void }) {
  const [amt, setAmt] = useState(legal.minRaiseTo);
  const [open, setOpen] = useState(false);
  useEffect(() => { setAmt(legal.minRaiseTo); }, [legal.minRaiseTo, legal.maxRaiseTo]);
  useEffect(() => { onRaiseOpenChange?.(legal.canRaise && open); return () => onRaiseOpenChange?.(false); }, [open, legal.canRaise, onRaiseOpenChange]);
  const act = (action: string, amount?: number) => { sfx.unlock(); send({ t: "action", action, amount }); setOpen(false); };
  const clamp = (n: number) => Math.max(legal.minRaiseTo, Math.min(legal.maxRaiseTo, Math.round(n)));
  const potAfterCall = legal.pot + legal.toCall;
  const presets: [string, number][] = [["Min", legal.minRaiseTo], ["½ Pot", clamp(legal.currentBet + potAfterCall / 2)], ["Pot", clamp(legal.currentBet + potAfterCall)], ["All-In", legal.maxRaiseTo]];
  const isBet = legal.currentBet === 0;
  return (
    <div className={"action-bar" + (big ? " big" : "")} data-testid="action-bar">
      {legal.canRaise && open && (
        <div className="raise-panel">
          <div className="presets">{presets.map(([l, v]) => <button key={l} className={"preset" + (amt === v ? " on" : "")} onClick={() => setAmt(v)}>{l}<small>{v.toLocaleString()}</small></button>)}</div>
          <div className="slider-row">
            <button className="step" onClick={() => setAmt(clamp(amt - Math.max(1, Math.round(legal.minRaiseTo / 10))))}>−</button>
            <input type="range" min={legal.minRaiseTo} max={legal.maxRaiseTo} step={1} value={amt} onChange={(e) => setAmt(Number(e.target.value))} data-testid="raise-slider" />
            <button className="step" onClick={() => setAmt(clamp(amt + Math.max(1, Math.round(legal.minRaiseTo / 10))))}>+</button>
          </div>
        </div>
      )}
      <div className="action-row aoa-next-pulse-soft">
        <button className="act fold" data-testid="btn-fold" onClick={() => act("fold")}>FOLD</button>
        {legal.canCheck
          ? <button className="act check" data-testid="btn-check" onClick={() => act("check")}>CHECK</button>
          : <button className="act call" data-testid="btn-call" onClick={() => act("call")}>CALL <small>{legal.toCall.toLocaleString()}</small></button>}
        {legal.canRaise && (open
          ? <button className="act raise go" data-testid="btn-raise-confirm" onClick={() => act(amt >= legal.maxRaiseTo ? "allin" : "raise", amt)}>{amt >= legal.maxRaiseTo ? "ALL-IN" : (isBet ? "BET " : "RAISE TO ")}<small>{amt.toLocaleString()}</small></button>
          : <button className="act raise" data-testid="btn-raise" onClick={() => setOpen(true)}>{isBet ? "BET" : "RAISE"}</button>)}
        {legal.canRaise && <button className="act allin" data-testid="btn-allin" onClick={() => act("allin")}>ALL-IN</button>}
      </div>
    </div>
  );
}

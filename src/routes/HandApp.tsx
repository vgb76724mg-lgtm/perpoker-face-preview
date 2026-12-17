import { useState } from "react";
import { usePoker, savedName, saveName, type Hello } from "../lib/socket";
import { PlayingCard } from "../components/Card";
import { ActionBar } from "../components/ActionBar";
import { AudioControls } from "../components/TopBar";
import { EmoteBar } from "../components/Chat";
import { FreeBadge, Logo } from "../components/Badge";
import { sfx } from "../audio/sfx";
import { statusText } from "./PlayApp";

export default function HandApp() {
  const params = new URLSearchParams(location.search);
  const urlRoom = (params.get("room") || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
  const [hello, setHello] = useState<Hello | null>(urlRoom.length === 4 ? { mode: "hand", room: urlRoom, name: savedName() || "Mate " + (10 + Math.floor(Math.random() * 90)) } : null);
  const [code, setCode] = useState(urlRoom); const [name, setName] = useState(savedName());
  if (!hello) return (
    <div className="hand-join" data-testid="hand-join">
      <Logo size={30} /><FreeBadge compact />
      <p>Scan the QR on the TV — or type the 4-letter room code:</p>
      <input className="code-in" placeholder="ABCD" maxLength={4} value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, ""))} />
      <input className="name-in" placeholder="Nickname" maxLength={14} value={name} onChange={(e) => setName(e.target.value)} />
      <button className="big-btn" disabled={code.length !== 4} onClick={() => { const n = name.trim() || "Mate"; saveName(n); sfx.unlock(); setHello({ mode: "hand", room: code, name: n }); }}>Sit Down</button>
    </div>
  );
  return <Hand hello={hello} />;
}

function Hand({ hello }: { hello: Hello }) {
  const { state, room, error, fatal, send } = usePoker(hello);
  const [peek, setPeek] = useState(false); const [hold, setHold] = useState(false);
  if (fatal) return <div className="hand-join"><Logo size={28} /><p className="err">{fatal}</p><a className="big-btn" href="/hand">Try another code</a></div>;
  if (!state || !room) return <div className="hand-join"><Logo size={28} /><p>Joining table {hello.room}…</p></div>;
  const me = state.youSeat >= 0 ? state.seats[state.youSeat] : null;
  const show = peek || hold;
  const myTurn = !!state.legal;
  return (
    <div className={"hand" + (myTurn ? " my-turn" : "")} data-testid="hand-screen" onPointerDown={() => sfx.unlock()}>
      <div className="hand-head"><Logo size={16} /><span className="code-chip">Room {room.code}</span><AudioControls /></div>
      <FreeBadge compact />
      <div className="hand-board" data-testid="hand-board">
        {[0, 1, 2, 3, 4].map((i) => state.board[i] ? <PlayingCard key={i} card={state.board[i]} w={52} /> : <div key={i} className="card-slot" style={{ width: 52, height: 73 }} />)}
      </div>
      <div className="hand-pot">POT <b>{state.pot.toLocaleString()}</b></div>
      <div className="hand-cards" data-testid="hole-cards"
        onPointerDown={() => setHold(true)} onPointerUp={() => setHold(false)} onPointerLeave={() => setHold(false)}>
        {me && me.hole.length === 2 ? (
          <>
            {me.hole.map((c) => <div key={c} className="hole-wrap">{show ? <PlayingCard card={c} w={138} className="deal-in" /> : <PlayingCard faceDown w={138} />}</div>)}
            {!show && <div className="peek-cover">👆 Hold to peek</div>}
          </>
        ) : <div className="no-cards">{me?.busted ? "You're busted!" : state.phase === "showdown" || state.phase === "waiting" ? "Waiting for the next deal…" : "Sitting this hand out"}</div>}
      </div>
      <button className={"peek-toggle" + (peek ? " on" : "")} data-testid="btn-peek" onClick={() => setPeek(!peek)}>{peek ? "🙈 Hide Cards" : "👀 Tap to Peek"}</button>
      <div className="hand-info">
        <span>Stack <b data-testid="my-stack">{me ? me.stack.toLocaleString() : "—"}</b></span>
        <span className="hint" data-testid="hand-hint">{show && state.hint ? state.hint : state.hint ? "Hand hidden" : ""}</span>
        {me?.bet ? <span>In: <b>{me.bet}</b></span> : null}
      </div>
      <div className="hand-actions">
        {myTurn ? <ActionBar legal={state.legal!} send={send} big /> : (
          <div className="hand-wait">
            <div className="status" data-testid="hand-status">{statusText(state)}</div>
            {me?.busted && <button className="big-btn" data-testid="btn-rebuy" onClick={() => send({ t: "rebuy" })}>Free Rebuy ({state.startingStack.toLocaleString()} Acid Chips)</button>}
            <EmoteBar send={send} />
          </div>
        )}
      </div>
      {error && <div className="toast">{error}</div>}
    </div>
  );
}

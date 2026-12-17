import { useMemo } from "react";
import { usePoker } from "../lib/socket";
import { PokerTableView } from "../components/Table";
import { QR } from "../components/QR";
import { ChatPanel } from "../components/Chat";
import { Bubbles } from "../components/Bubbles";
import { AudioControls } from "../components/TopBar";
import { FreeBadge, Logo } from "../components/Badge";
import { statusText } from "./PlayApp";
import { sfx } from "../audio/sfx";

export default function TvApp() {
  const hello = useMemo(() => ({ mode: "tv" as const }), []);
  const { state, room, chat, banter, send } = usePoker(hello);
  if (!state || !room) return <div className="lobby"><Logo size={48} /><p>Setting up the living-room table…</p><FreeBadge /></div>;
  const handUrl = location.origin + "/hand?room=" + room.code;
  const humans = state.seats.filter((p) => p && !p.isBot).length;
  const host = (m: Record<string, unknown>) => { sfx.unlock(); send(m); };
  return (
    <div className="tv" data-testid="tv-screen">
      <div className="tv-main">
        <div className="tv-head"><Logo size={30} /><FreeBadge /><AudioControls /></div>
        <PokerTableView s={state} big banter={banter} />
        <Bubbles items={banter.filter((b) => !b.avatar)} />
        <div className="tv-status">{statusText(state)}</div>
      </div>
      <aside className="tv-side">
        <div className="tv-qr-card">
          <QR url={handUrl} size={250} testId="tv-qr" />
          <div className="tv-code" data-testid="tv-code">{room.code}</div>
          <div className="tv-scan">📱 Scan on your phone to get your private cards!</div>
        </div>
        <div className="tv-controls">
          <button className="big-btn" data-testid="tv-start" onClick={() => host({ t: "start" })} disabled={state.phase !== "waiting" && state.phase !== "showdown"}>▶ Start Hand</button>
          <button className="big-btn ghost" data-testid="tv-fill" onClick={() => host({ t: "fillBots", count: 5 })} disabled={room.freeSeats === 0}>🤖 Fill Empty Seats with Bots</button>
          <button className="big-btn ghost" data-testid="tv-new" onClick={() => host({ t: "newGame" })}>🔄 New Game</button>
          <div className="row tv-stacks" data-testid="tv-stack-presets"><span>Acid Chips:</span>{[1000, 5000, 10000].map((v) => <button key={v} className={"preset" + (state.startingStack === v ? " on" : "")} data-testid={"tv-stack-" + v} onClick={() => host({ t: "settings", startingStack: v })}>{v.toLocaleString()}</button>)}</div>
          <label className="row"><input type="checkbox" checked={room.autoDeal} onChange={(e) => host({ t: "autoDeal", on: e.target.checked })} /> Auto-deal</label>
          <div className="muted">{humans} on phones · {room.bots} High Rollers · {room.freeSeats} free seats</div>
        </div>
        <ChatPanel chat={chat} compact />
      </aside>
    </div>
  );
}

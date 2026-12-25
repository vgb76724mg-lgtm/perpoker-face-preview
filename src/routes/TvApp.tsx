import { useEffect, useMemo, useState } from "react";
import { TvIntervalQr, useTvQrToggle } from "./TvIntervalQr";
import { aoa } from "../audio/aoa";
import { usePoker } from "../lib/socket";
import { PokerTableView } from "../components/Table";
import { QR } from "../components/QR";
import { ChatPanel } from "../components/Chat";
import { Bubbles } from "../components/Bubbles";
import { AudioControls } from "../components/TopBar";
import { FreeBadge, Logo } from "../components/Badge";
import { statusText } from "./PlayApp";
import { sfx } from "../audio/sfx";
import { SpeedDial, useApplySavedSpeed } from "../components/SpeedDial";
import { FuseBoardPanel, useApplySavedFuse, useFuseBoard } from "../components/FuseBoard";
import { PubBackdrop } from "../components/PubBackdrop";
import { CheatSheetButton } from "../components/CheatSheet";
import { hearth } from "../audio/hearth";
import { SettingsDrawer } from "../components/TopBar";
import { InviteFriendButton } from "../components/InviteFriend";
import { AfkLayer, ShotClockDial, type AfkRoom } from "../additions/AfkLayer";
import { ShopLandlord } from "../additions/ShopLandlord";
import { TvPhoneEscape } from "../additions/EscapeButtons";
import { PubBotBar, PubBotOwner } from "../components/PubBots";
import "../additions/grownup.css";

/** True on portrait or narrow (<=760px) screens, kept live on rotate/resize. */
function useNarrowTv() {
  const q = "(max-width: 760px), (orientation: portrait)";
  const [n, setN] = useState(() => typeof window !== "undefined" && !!window.matchMedia && window.matchMedia(q).matches);
  useEffect(() => {
    if (!window.matchMedia) return;
    const m = window.matchMedia(q);
    const f = () => setN(m.matches);
    f();
    m.addEventListener("change", f);
    return () => m.removeEventListener("change", f);
  }, []);
  return n;
}

export default function TvApp() {
  useEffect(() => aoa.attach(), []); // subtle fairground bed (off by default, single instance)
  useEffect(() => hearth.attach(), []); // v1.7 Cosy Pub Hearth ambience on /tv (single instance, stops on leave)
  const [settingsOpen, setSettingsOpen] = useState(false);
  const hello = useMemo(() => ({ mode: "tv" as const }), []);
  const { state, room, chat, banter, emojis, send } = usePoker(hello);
  const [qrManual, setQrManual] = useTvQrToggle(state?.phase);
  const narrowTv = useNarrowTv();
  const fuse = useFuseBoard();
  useApplySavedSpeed(room, send);
  useApplySavedFuse(room, send);
  if (!state || !room) return <div className="lobby">{narrowTv && <TvPhoneEscape />}<Logo size={48} /><p>Setting up the living-room table…</p><FreeBadge /></div>;
  const handUrl = location.origin + "/hand?room=" + room.code;
  // Exactly ONE join QR on the TV at a time: the built-in side-panel card on the start menu (waiting),
  // the clean centred big card between rounds, or the centred card when the host taps 📱 QR.
  // Narrow/portrait screens stack the side panel below the fold, so the start menu uses the centred big card there instead.
  const qrShown = qrManual === null ? state.phase === "waiting" || state.phase === "showdown" : qrManual;
  const sideQrVisible = (qrManual === null ? state.phase === "waiting" : qrManual && state.phase === "waiting");
  const bigQrVisible = qrShown && !sideQrVisible;
  const humans = state.seats.filter((p) => p && !p.isBot).length;
  const host = (m: Record<string, unknown>) => { sfx.unlock(); send(m); };
  return (
    <div className={"tv theme-" + fuse.theme} data-testid="tv-screen" data-theme={fuse.theme} data-qr={sideQrVisible ? "side" : bigQrVisible ? "big" : "off"}>
      <div className="tv-main">
        <PubBackdrop big />
        <ShopLandlord s={state} compact={narrowTv} />
        <AfkLayer s={state} room={room as AfkRoom} send={send} where="tv" />
        <div className="tv-head">{narrowTv && <TvPhoneEscape />}<Logo size={30} /><FreeBadge /><CheatSheetButton /><AudioControls /><button className={"ibtn tv-qr-toggle" + (qrShown ? " on" : "")} onClick={() => setQrManual(!qrShown)} title="Show / hide big join QR" aria-pressed={qrShown} data-testid="tv-qr-toggle">📱 QR</button><button className="ibtn" onClick={() => setSettingsOpen(true)} title="Settings" data-testid="btn-settings">⚙️</button></div>
        {settingsOpen && <SettingsDrawer onClose={() => setSettingsOpen(false)} extra={<PubBotOwner room={room} send={send} />} />}
        <PokerTableView s={state} big banter={banter} emojis={emojis} />
        <Bubbles items={banter.filter((b) => !b.avatar)} />
        <TvIntervalQr show={bigQrVisible} url={handUrl} code={room.code} phase={state.phase} game="Perpoker Face" />
        <div className="tv-status">{statusText(state)}</div>
      </div>
      <aside className="tv-side">
        <div className="tv-qr-card" hidden={!sideQrVisible}>
          <QR url={handUrl} size={250} testId="tv-qr" />
          <div className="tv-code" data-testid="tv-code">{room.code}</div>
          <div className="tv-scan">📱 Scan on your phone to get your private cards!</div>
          <InviteFriendButton game="Perpoker Face" getUrl={() => handUrl} />
        </div>
        <div className="tv-controls">
          <button className="big-btn" data-testid="tv-start" onClick={() => host({ t: "start" })} disabled={state.phase !== "waiting" && state.phase !== "showdown"}>▶ Start Hand</button>
          <PubBotBar room={room} send={send} where="tv" />
          <button className="big-btn ghost" data-testid="tv-fill" onClick={() => host({ t: "fillBots", count: 5 })} disabled={room.freeSeats === 0}>🤖 Fill Empty Seats</button>
          <button className="big-btn ghost" data-testid="tv-new" onClick={() => host({ t: "newGame" })}>🔄 New Game</button>
          <div className="row tv-stacks" data-testid="tv-stack-presets"><span>Acid Chips:</span>{[1000, 5000, 10000].map((v) => <button key={v} className={"preset" + (state.startingStack === v ? " on" : "")} data-testid={"tv-stack-" + v} onClick={() => host({ t: "settings", startingStack: v })}>{v.toLocaleString()}</button>)}</div>
          <SpeedDial room={room} send={send} />
          <ShotClockDial room={room as AfkRoom} send={send} />
          <details className="tv-fuse-dials" data-testid="tv-fuse-dials"><summary>⚡ Fuse Board Shortcuts</summary><FuseBoardPanel room={room} send={send} compact /></details>
          <label className="row"><input type="checkbox" checked={room.autoDeal} onChange={(e) => host({ t: "autoDeal", on: e.target.checked })} /> Auto-deal</label>
          <details className="tv-emoji-dials" data-testid="tv-emoji-dials"><summary>🎛️ Emoji pop-ups (host)</summary>
            <label className="row"><input type="checkbox" data-testid="tv-emoji-on" checked={room.emojiOn !== false} onChange={(e) => host({ t: "settings", emojiOn: e.target.checked })} /> Show phone emojis</label>
            <div className="row" data-testid="tv-emoji-max"><span>Max per seat:</span>{[1, 2].map((v) => <button key={v} className={"preset" + ((room.emojiMax ?? 2) === v ? " on" : "")} data-testid={"tv-emoji-max-" + v} onClick={() => host({ t: "settings", emojiMax: v })}>{v}</button>)}</div>
          </details>
          <div className="muted">{humans} on phones · {(room.pubBots ?? 0) > 0 ? room.pubBots + " Pub Bots" + (room.bots - (room.pubBots ?? 0) > 0 ? " · " + (room.bots - (room.pubBots ?? 0)) + " High Rollers" : "") : room.bots + " High Rollers"} · {room.freeSeats} free seats</div>
        </div>
        <ChatPanel chat={chat} compact />
      </aside>
    </div>
  );
}

import { useEffect, useMemo, useRef, useState } from "react";
import { aoa } from "../audio/aoa";
import { usePoker, savedName, saveName, type Hello } from "../lib/socket";
import { PokerTableView } from "../components/Table";
import { PlayingCard } from "../components/Card";
import { ActionBar } from "../components/ActionBar";
import { TopBar } from "../components/TopBar";
import { EmojiFab } from "../components/EmojiFab";
import { ProfileEditor, ProfileBadge, loadProfile, saveProfile, profileToAvatar, type Profile } from "../components/ProfilePic";
import { ChatPanel } from "../components/Chat";
import { Bubbles } from "../components/Bubbles";
import { QR } from "../components/QR";
import { FreeBadge, Logo } from "../components/Badge";
import { FeedbackPop, noteHandFinished } from "../components/FeedbackPop";
import { BOT_STYLE } from "../lib/bots";
import { hearth } from "../audio/hearth";
import { Avatar } from "../components/Avatar";
import { sfx } from "../audio/sfx";
import { shareRecap } from "../lib/recap";
import type { TableState, RoomMeta } from "../lib/types";
import { SpeedDial, useApplySavedSpeed } from "../components/SpeedDial";
import { FuseBoardPanel, useApplySavedFuse, useFuseBoard } from "../components/FuseBoard";
import { PubBackdrop } from "../components/PubBackdrop";
import { fuseBoard } from "../lib/fuseBoard";
import { getCoachTip } from "../lib/coach";
import { InviteFriendButton } from "../components/InviteFriend";
import { AfkLayer, ShotClockDial, type AfkRoom } from "../additions/AfkLayer";
import { ShopLandlord } from "../additions/ShopLandlord";
import { PubBotBar, PubBotOwner } from "../components/PubBots";
import "../additions/grownup.css";

export default function PlayApp() {
  useEffect(() => aoa.attach(), []); // subtle fairground bed (off by default, single instance)
  useEffect(() => hearth.attach(), []); // v1.7 Cosy Pub Hearth ambience on /play (single instance, stops on leave)
  const params = new URLSearchParams(location.search);
  const urlRoom = (params.get("room") || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
  const [hello, setHello] = useState<Hello | null>(urlRoom.length === 4 ? { mode: "join", room: urlRoom, name: savedName() || "Mate" } : null);
  if (!hello) return <Lobby onGo={(h) => { sfx.unlock(); setHello(h); }} />;
  return <Game hello={hello} />;
}

function Lobby({ onGo }: { onGo: (h: Hello) => void }) {
  const [name, setName] = useState(savedName());
  const [bots, setBots] = useState(3);
  const [code, setCode] = useState("");
  const nm = () => { const n = name.trim() || "You"; saveName(n); return n; };
  return (
    <div className="lobby" data-testid="lobby">
      <Logo size={40} />
      <div className="tag">No-Limit Texas Hold'em vs the <b>High Rollers</b></div>
      <FreeBadge />
      <div className="lineup">{Object.keys(BOT_STYLE).map((k, i) => <Avatar key={k} botKey={k} name={k} seat={i} size={52} />)}</div>
      <button className="big-btn solo aoa-next-pulse" data-testid="btn-solo" onClick={() => onGo({ mode: "solo", name: nm(), bots: 5 })}>▶ Play Solo vs High Rollers</button>
      <input className="name-in" placeholder="Your nickname (optional)" maxLength={14} value={name} onChange={(e) => setName(e.target.value)} />
      <div className="lobby-row">
        <div className="lobby-card">
          <b>👥 Create Room / Invite Mates</b>
          <label>House Players to fill seats: <b>{bots}</b><input type="range" min={0} max={5} value={bots} onChange={(e) => setBots(Number(e.target.value))} /></label>
          <button className="big-btn" data-testid="btn-create" onClick={() => onGo({ mode: "create", name: nm(), bots })}>Create Room</button>
          <button className="big-btn small pub-fill" data-testid="lobby-pub-fill" onClick={() => onGo({ mode: "create", name: nm(), bots: 0, pubBots: 5 })}>🍻 + Fill Table with Pub Bots</button>
        </div>
        <div className="lobby-card">
          <b>🔑 Join Room</b>
          <input className="code-in" placeholder="ABCD" maxLength={4} value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, ""))} />
          <button className="big-btn" disabled={code.length !== 4} onClick={() => onGo({ mode: "join", room: code, name: nm() })}>Join</button>
        </div>
      </div>
      <div className="lobby-links"><a href="/tv">📺 Living-room TV table</a> · <a href="/hand">📱 Phone hand controller</a></div>
      {/* Save to Contacts for returning players (27 Dec 2026, JS47): plain native vCard link. */}
      <a className="aoaContactLink" href="/arcades-on-acid.vcf" data-testid="lobby-save-contact" style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", minHeight: 44, padding: "6px 16px", margin: "10px auto 0", borderRadius: 14, border: "2px solid #ffd54f", background: "rgba(255,255,255,.08)", color: "#fff", fontWeight: 900, fontSize: 16, textDecoration: "none", touchAction: "manipulation" }}>📇 Save to Contacts</a>
    </div>
  );
}

function Game({ hello }: { hello: Hello }) {
  const { state, room, chat, banter, emojis, error, fatal, send } = usePoker(hello);
  useApplySavedSpeed(room, send);
  useApplySavedFuse(room, send);
  const [showInvite, setShowInvite] = useState(false);
  const [prof, setProf] = useState<Profile>(loadProfile()); const [editProf, setEditProf] = useState(false);
  const seated = !!state && state.youSeat >= 0;
  useEffect(() => { if (seated) send({ t: "avatar", avatar: profileToAvatar(loadProfile()) }); }, [seated, send]);
  const [showChat, setShowChat] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [blindHint, setBlindHint] = useState<string | null>(null);
  const blindHintTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fuse = useFuseBoard();
  // OLL-350: local "Go Blind" — hides MY hole cards on this screen only (no server change); resets at showdown / new hand.
  const [goBlind, setGoBlind] = useState(false);
  const [raiseOpen, setRaiseOpen] = useState(false);
  const gbPhase = state?.phase; const gbHand = state?.handNo;
  useEffect(() => { if (gbPhase === "showdown" || gbPhase === "waiting") setGoBlind(false); }, [gbPhase, gbHand]);
  // OLL-354: sync MY Go Blind / Peek state to the server so every phone + the TV shows my 🙈 BLIND seat badge.
  // OLL-354: count finished hands I was actually dealt into, for the spaced-out feedback pop-up.
  const fbCounted = useRef<number>(-1);
  const fbMe = state && state.youSeat >= 0 ? state.seats[state.youSeat] : null;
  const fbDealt = !!fbMe && (fbMe.inHand || !!fbMe.folded || (fbMe.holeCount ?? 0) > 0);
  useEffect(() => {
    if (gbPhase === "showdown" && fbDealt && gbHand != null && fbCounted.current !== gbHand) { fbCounted.current = gbHand; noteHandFinished(); }
  }, [gbPhase, gbHand, fbDealt]);
  const gbSent = useRef(false);
  const gbSeated = !!state && state.youSeat >= 0;
  useEffect(() => {
    if (goBlind && !gbSent.current) { gbSent.current = true; send({ t: "setPlayingBlind", on: true }); }
    else if (!goBlind && gbSent.current) { gbSent.current = false; send({ t: "setPlayingBlind", on: false }); }
  }, [goBlind, gbHand, gbSeated, send]);
  if (fatal) return <div className="lobby"><Logo size={32} /><p className="err">{fatal}</p><a className="big-btn" href="/play">Back to lobby</a></div>;
  if (!state || !room) return <div className="lobby"><Logo size={32} /><p>Shuffling up and dealing…</p></div>;
  const me = state.youSeat >= 0 ? state.seats[state.youSeat] : null;
  const isBlind = !!(me?.isBlind && me.inHand && !me.folded && state.phase !== "showdown");
  // v1.5b: "Deal Blind" is a preference for NEW hands only; it never flips the current hand's cards.
  const blindPref = !!me?.blindPref;
  const handActive = !!me && me.inHand && state.phase !== "waiting" && state.phase !== "showdown";
  const localBlind = goBlind && !!me && me.holeCount > 0 && state.phase !== "showdown";
  const hideMine = isBlind || localBlind;
  const canLook = isBlind && !!me && !me.folded && me.holeCount > 0;
  const coachTip = fuse.coachOn ? getCoachTip(state) : null;
  const toggleBlind = (on: boolean) => {
    sfx.unlock(); send({ t: "setBlind", on });
    if (blindHintTimer.current) clearTimeout(blindHintTimer.current);
    const msg = handActive && !isBlind ? (on ? "Next hand dealt blind" : "Next hand dealt face-up") : on ? "New hands dealt blind" : null;
    setBlindHint(msg);
    if (msg) blindHintTimer.current = setTimeout(() => setBlindHint(null), 2200);
  };
  const peekNow = () => { sfx.unlock(); sfx.flick(); send({ t: "peekCards" }); };
  const inviteUrl = location.origin + "/play?room=" + room.code;
  return (
    <div className={"play theme-" + fuse.theme + (raiseOpen ? " raise-open" : "")} data-testid="play-screen" data-theme={fuse.theme}>
      <TopBar right={<>{room.mode !== "solo" && <button className="code-chip" onClick={() => setShowInvite(true)} data-testid="room-code">Room {room.code} · Invite</button>}<button className={"ibtn" + (fuse.coachOn ? " on" : " off")} onClick={() => fuseBoard.set({ coachOn: !fuse.coachOn })} title="Toggle Poker Coach Hints" data-testid="btn-coach-toggle">💡</button><button className="ibtn" onClick={() => setShowChat(!showChat)} title="Chat">💬</button>{state.youSeat >= 0 && <button className="head-profile" data-testid="play-profile" aria-label="Change your profile pic" onClick={() => setEditProf(true)}><ProfileBadge profile={prof} name={me?.name || ""} size={26} /></button>}</>}
        settingsExtra={<><SpeedDial room={room} send={send} canChange={room.isHost} /><FuseBoardPanel room={room} send={send} canChange={room.isHost} blindOn={blindPref} onToggleBlind={toggleBlind} />{<PubBotOwner room={room} send={send} />}{room.isHost ? <><HostTools s={state} room={room} send={send} /><ShotClockDial room={room as AfkRoom} send={send} /></> : null}</>} />
      <main className="play-main">
        <PubBackdrop />
        <ShopLandlord s={state} compact />
        <AfkLayer s={state} room={room as AfkRoom} send={send} where="play" />
        <PokerTableView s={state} heroSeat={state.youSeat} banter={banter} emojis={emojis} onPeek={peekNow} heroBlind={localBlind} onHeroUnblind={() => { setGoBlind(false); if (isBlind) send({ t: "peekCards" }); }} />
        <Bubbles items={banter.filter((b) => !b.avatar)} />
        {showChat && <div className="chat-pop"><ChatPanel chat={chat} send={send} /></div>}
      </main>
      {room.mode !== "solo" && (room.freeSeats > 0 || (room.pubBots ?? 0) > 0) && state.phase === "waiting" && <PubBotBar room={room} send={send} where="play" />}
      <EmojiFab send={send} enabled={room.emojiOn !== false && state.youSeat >= 0} blindPill={state.youSeat >= 0 ? { on: localBlind || isBlind, onToggle: () => { if (localBlind || isBlind) { setGoBlind(false); if (isBlind) send({ t: "peekCards" }); } else setGoBlind(true); } } : null} />
      {(localBlind || isBlind) && <div className="blind-corner-pill" data-testid="blind-corner">🙈 BLIND</div>}
      {state.youSeat >= 0 && <InviteFriendButton game="Perpoker Face" getUrl={() => inviteUrl} className="friend-nudge" label="+ Friend" testId="btn-friend-nudge" />}
      {editProf && <ProfileEditor value={prof} name={me?.name || ""} onChange={(p) => { setProf(p); saveProfile(p); send({ t: "avatar", avatar: profileToAvatar(p) }); }} onClose={() => setEditProf(false)} />}
      <footer className="play-foot">
        {me && me.holeCount > 0 && (
          <div className={"hero-fan" + (me.folded ? " folded" : "") + (localBlind ? " local-blind" : "")} data-testid="hero-fan" data-local-blind={localBlind ? "1" : "0"}
            onClick={localBlind ? () => { setGoBlind(false); if (isBlind) send({ t: "peekCards" }); } : isBlind ? peekNow : undefined} title={hideMine ? "Tap to look at your cards" : undefined}>
            {me.hole.length === 2 && !hideMine
              ? me.hole.map((c, i) => <PlayingCard key={c} card={c} w={64} bigIndex className={"fan-c fan-c" + i} />)
              : [0, 1].map((j) => <PlayingCard key={j} faceDown w={64} className={"fan-c fan-c" + j} />)}
            {isBlind && <span className="hero-fan-peek">👀 Look</span>}
          </div>
        )}
        {state.youSeat >= 0 && (
          <div className="play-helpers">
            {canLook && <button className="peek-btn" data-testid="btn-peek" onClick={peekNow}>👀 Look at Cards</button>}
            {blindHint && <span className="blind-next-hint" data-testid="blind-next-hint">{blindHint}</span>}
            {coachTip && !localBlind && <div className={"coach-tip " + coachTip.tone} data-testid="coach-tip"><b>💡 {coachTip.badge}:</b> {coachTip.text}</div>}
          </div>
        )}
        {state.legal ? <ActionBar legal={state.legal} send={send} onRaiseOpenChange={setRaiseOpen} /> : (() => {
          const winHand = state.phase === "showdown" && state.summary?.showdown
            ? state.summary.winners.find((w) => w.handName)?.handName || ""
            : "";
          const hintLabel = state.phase === "showdown"
            ? (winHand ? "🏆 " + winHand : "")
            : me?.folded
              ? ""
              : (isBlind || localBlind)
                ? "🙈 Playing Blind"
                : state.hint
                  ? "🃏 " + state.hint
                  : "";
          return (
          <div className="status-row">
            {hintLabel && <span className="hint" data-testid="hand-hint">{hintLabel}</span>}
            <span className="status" data-testid="hand-status">{(room as any).waitingNextHand || (me && !me.inHand && state.phase !== "waiting" && state.phase !== "showdown" && !me.busted) ? "You're seated — dealt in next hand!" : statusText(state)}</span>
            {me?.busted && <button className="big-btn small" data-testid="btn-rebuy" onClick={() => { aoa.playTokenDrop(); send({ t: "rebuy" }); }}>Free Rebuy ({state.startingStack.toLocaleString()})</button>}
            {room.isHost && (state.phase === "waiting" || (state.phase === "showdown" && !room.autoDeal)) && <button className="big-btn small aoa-next-pulse" data-testid="btn-deal" onClick={() => send({ t: "start" })}>Deal Hand</button>}
            {room.isHost && room.freeSeats > 0 && state.phase !== "preflop" && room.mode !== "solo" && <button className="big-btn small ghost" onClick={() => send({ t: "fillBots", count: 5 })}>+ Fill Empty Seats</button>}
            {state.phase === "showdown" && <button className="big-btn small ghost" data-testid="btn-recap" onClick={async () => { setToast(await shareRecap(state)); setTimeout(() => setToast(null), 2500); }}>Share Hand Recap</button>}
          </div>
          );
        })()}
        {state.legal && localBlind && !isBlind ? <div className="hint-mini">🙈 Playing Blind — tap 👀 Peek or your cards to reveal</div> : state.legal && (isBlind ? <div className="hint-mini">🙈 Playing Blind — tap cards or 👀 Look at Cards to reveal</div> : state.hint ? <div className="hint-mini">🃏 {state.hint}</div> : null)}
      </footer>
      <FeedbackPop />
      {(error || toast) && <div className="toast">{error || toast}</div>}
      {showInvite && (
        <div className="drawer-bg" onClick={() => setShowInvite(false)}>
          <div className="invite" onClick={(e) => e.stopPropagation()}>
            <h3>Invite mates — just scan!</h3>
            <QR url={inviteUrl} size={260} testId="invite-qr" />
            <InviteFriendButton game="Perpoker Face" getUrl={() => inviteUrl} testId="btn-invite-friend-drawer" />
            <div className="room-code-big">{room.code}</div>
            <p className="muted">Point your phone camera at the code. No logins, no typing.</p>
            <button className="big-btn small" onClick={() => setShowInvite(false)}>Done</button>
          </div>
        </div>
      )}
    </div>
  );
}

export function statusText(s: TableState): string {
  if (s.phase === "waiting") return "Waiting for the deal…";
  if (s.phase === "showdown") return s.summary?.winners.map((w) => w.name + " wins " + w.amount.toLocaleString()).join(" · ") || "";
  if (s.streetHeld) return "🪙 Bets sweeping into the pot…";
  const p = s.seats[s.toAct]; return p ? (p.isBot ? p.name + " is thinking…" : "Waiting for " + p.name + "…") : "";
}

export function HostTools({ s, room, send }: { s: TableState; room: RoomMeta; send: (m: Record<string, unknown>) => void }) {
  const blinds = [10, 20, 25, 50, 100];
  const stacks = [1000, 5000, 10000];
  return (
    <div className="host-tools">
      <h4>🎛️ Host dials</h4>
      <div className="row" data-testid="stack-presets">Starting Acid Chips: {stacks.map((v) => <button key={v} className={"preset" + (s.startingStack === v ? " on" : "")} data-testid={"stack-" + v} onClick={() => send({ t: "settings", startingStack: v })}>{v.toLocaleString()}</button>)}</div>
      <label className="row"><input type="checkbox" checked={room.autoDeal} onChange={(e) => send({ t: "autoDeal", on: e.target.checked })} /> Auto-deal next hand</label>
      <label className="row"><input type="checkbox" checked={s.escalate} onChange={(e) => send({ t: "settings", escalate: e.target.checked })} /> Blind escalation (double every 8 hands)</label>
      <div className="row">Big blind: {blinds.map((b) => <button key={b} className={"preset" + (s.bigBlind === b ? " on" : "")} onClick={() => send({ t: "settings", bigBlind: b })}>{b / 2}/{b}</button>)}</div>
      <label className="row"><input type="checkbox" data-testid="emoji-on" checked={room.emojiOn !== false} onChange={(e) => send({ t: "settings", emojiOn: e.target.checked })} /> 😂 Phone emoji pop-ups</label>
      <div className="row" data-testid="emoji-max">Max emojis per seat: {[1, 2].map((v) => <button key={v} className={"preset" + ((room.emojiMax ?? 2) === v ? " on" : "")} data-testid={"emoji-max-" + v} onClick={() => send({ t: "settings", emojiMax: v })}>{v}</button>)}</div>
      <div className="row"><button className="preset" onClick={() => send({ t: "fillBots", count: 5 })}>Fill Empty Seats</button><button className="preset" onClick={() => send({ t: "removeBots" })}>Remove House Players</button><button className="preset" onClick={() => send({ t: "newGame" })}>New game</button></div>
    </div>
  );
}

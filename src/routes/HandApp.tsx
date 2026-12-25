import { useEffect, useRef, useState } from "react";
import { aoa } from "../audio/aoa";
import { usePoker, savedName, saveName, type Hello } from "../lib/socket";
import { PlayingCard } from "../components/Card";
import { ActionBar } from "../components/ActionBar";
import { AudioControls } from "../components/TopBar";
import { EmoteBar } from "../components/Chat";
import { FreeBadge, Logo } from "../components/Badge";
import { sfx } from "../audio/sfx";
import { statusText } from "./PlayApp";
import { EmojiFab } from "../components/EmojiFab";
import { ProfileEditor, ProfileBadge, loadProfile, saveProfile, profileToAvatar, type Profile } from "../components/ProfilePic";
import { BidTicker } from "../components/BidTicker";
import { CheatSheetButton } from "../components/CheatSheet";
import { useFuseBoard } from "../components/FuseBoard";
import { showdownFx, winnerCallouts } from "../lib/showdownFx";
import { fuseBoard } from "../lib/fuseBoard";
import { getCoachTip } from "../lib/coach";
import { AfkLayer, type AfkRoom } from "../additions/AfkLayer";
import { HandSoloEscape } from "../additions/EscapeButtons";
import { PubBotBar } from "../components/PubBots";
import { SeatChipStack } from "../additions/chipStacks";
import "../additions/grownup.css";

export default function HandApp() {
  useEffect(() => aoa.attach(), []); // subtle fairground bed (off by default, single instance)
  const params = new URLSearchParams(location.search);
  const urlRoom = (params.get("room") || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
  const [hello, setHello] = useState<Hello | null>(urlRoom.length === 4 ? { mode: "hand", room: urlRoom, name: savedName() || "Mate " + (10 + Math.floor(Math.random() * 90)) } : null);
  const [code, setCode] = useState(urlRoom); const [name, setName] = useState(savedName());
  const [prof, setProf] = useState<Profile>(loadProfile()); const [editProf, setEditProf] = useState(false);
  if (!hello) return (
    <div className="hand-join" data-testid="hand-join">
      <HandSoloEscape />
      <Logo size={30} /><FreeBadge compact />
      <p>Scan the QR on the TV — or type the 4-letter room code:</p>
      <input className="code-in" placeholder="ABCD" maxLength={4} value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, ""))} />
      <input className="name-in" placeholder="Nickname" maxLength={14} value={name} onChange={(e) => setName(e.target.value)} />
      <button className="join-profile" data-testid="join-profile" onClick={() => setEditProf(true)}><ProfileBadge profile={prof} name={name} size={64} /><span>📸 Set your profile pic</span></button>
      {editProf && <ProfileEditor value={prof} name={name} onChange={(p) => { setProf(p); saveProfile(p); }} onClose={() => setEditProf(false)} />}
      <button className={"big-btn" + (code.length === 4 ? " aoa-next-pulse" : "")} disabled={code.length !== 4} onClick={() => { const n = name.trim() || "Mate"; saveName(n); sfx.unlock(); setHello({ mode: "hand", room: code, name: n }); }}>Sit Down</button>
    </div>
  );
  return <Hand hello={hello} />;
}

const HINT_KEY = "pf_peek_hint_seen_v1";

function Hand({ hello }: { hello: Hello }) {
  const { state, room, error, fatal, send, emojis } = usePoker(hello);
  const [prof, setProf] = useState<Profile>(loadProfile()); const [editProf, setEditProf] = useState(false);
  const applyProfile = (p: Profile) => { setProf(p); saveProfile(p); send({ t: "avatar", avatar: profileToAvatar(p) }); };
  const seated = !!state && state.youSeat >= 0;
  useEffect(() => { if (seated) send({ t: "avatar", avatar: profileToAvatar(loadProfile()) }); }, [seated, send]);
  const [locked, setLocked] = useState(false);   // "Lock Open" for solo / remote players
  const [holding, setHolding] = useState(false); // thumb is down on the cards
  const [lift, setLift] = useState(0);           // 0..1 peel amount while sliding up
  const [hint, setHint] = useState(false);
  const start = useRef<{ x: number; y: number; id: number } | null>(null);
  const fuse = useFuseBoard();
  // OLL-350: local "Go Blind" — keeps MY cards face-down on this phone until 👀 Peek; resets at showdown / new hand.
  const [goBlind, setGoBlind] = useState(false);
  const gbPhase = state?.phase; const gbHand = state?.handNo;
  useEffect(() => { if (gbPhase === "showdown" || gbPhase === "waiting") setGoBlind(false); }, [gbPhase, gbHand]);
  // OLL-354: sync MY Go Blind / Peek state to the server so the TV + other phones show my 🙈 BLIND seat badge.
  const gbSent = useRef(false);
  const gbSeated = !!state && state.youSeat >= 0;
  useEffect(() => {
    if (goBlind && !gbSent.current) { gbSent.current = true; send({ t: "setPlayingBlind", on: true }); }
    else if (!goBlind && gbSent.current) { gbSent.current = false; send({ t: "setPlayingBlind", on: false }); }
  }, [goBlind, gbHand, gbSeated, send]);
  const revealed = (locked || holding) && !goBlind;

  // v1.5 Play Blind on /hand: tell server when player actually peeks (hold or Lock Open) so TV clears their 🙈 BLIND badge
  const blindServer = !!(state && state.youSeat >= 0 && state.seats[state.youSeat]?.isBlind);
  useEffect(() => {
    if (revealed && blindServer) send({ t: "peekCards" });
  }, [revealed, blindServer, state?.handNo, send]);

  // one-time 2-second flash hint, once per phone
  const hasCards = !!state && state.youSeat >= 0 && (state.seats[state.youSeat]?.hole.length ?? 0) === 2;
  useEffect(() => {
    if (!hasCards) return;
    let seen = false; try { seen = localStorage.getItem(HINT_KEY) === "1"; } catch { /* */ }
    if (seen) return;
    try { localStorage.setItem(HINT_KEY, "1"); } catch { /* */ }
    setHint(true);
    const t = setTimeout(() => setHint(false), 2000);
    return () => clearTimeout(t);
  }, [hasCards]);

  if (fatal) return <div className="hand-join"><HandSoloEscape /><Logo size={28} /><p className="err">{fatal}</p><a className="big-btn" href="/hand">Try another code</a></div>;
  if (!state || !room) return <div className="hand-join"><HandSoloEscape /><Logo size={28} /><p>Joining table {hello.room}…</p></div>;
  const me = state.youSeat >= 0 ? state.seats[state.youSeat] : null;
  const myTurn = !!state.legal;
  const isBlind = !!(me?.isBlind && me.inHand && !me.folded && state.phase !== "showdown");
  const handFx = showdownFx(state); // showdown spotlight: exact winning 5 cards
  const coachTip = fuse.coachOn && !goBlind ? getCoachTip(state) : null;
  const localBlind = goBlind && hasCards && state.phase !== "showdown";

  const release = () => {
    if (!start.current) return;
    start.current = null;
    setHolding((h) => { if (h && !locked) sfx.setDown(); return false; });
    setLift(0);
  };
  const onDown = (e: React.PointerEvent) => {
    sfx.unlock();
    if (!me || me.hole.length !== 2) return;
    start.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* */ }
    setHolding(true); setLift(1); setHint(false);
    if (!locked) sfx.flick();
  };
  const onMove = (e: React.PointerEvent) => {
    if (!start.current || start.current.id !== e.pointerId) return;
    const dy = start.current.y - e.clientY; // swipe up = positive
    setLift(Math.max(0.35, Math.min(1, 0.55 + dy / 120)));
  };

  const peel = locked ? 1 : holding ? lift : 0;
  return (
    <div className={"hand theme-" + fuse.theme + (myTurn ? " my-turn" : "")} data-testid="hand-screen" data-theme={fuse.theme}>
      <div className="hand-head"><HandSoloEscape /><Logo size={16} /><span className="code-chip">Room {room.code}</span>{(isBlind || localBlind) && <span className="hand-blind-pill" data-testid="hand-blind-badge">🙈 BLIND</span>}<button className={"ibtn" + (fuse.coachOn ? " on" : " off")} onClick={() => fuseBoard.set({ coachOn: !fuse.coachOn })} title="Toggle Poker Coach Hints" data-testid="btn-coach-toggle">💡</button><CheatSheetButton />{state.youSeat >= 0 && <button className="head-profile" data-testid="hand-profile" aria-label="Change your profile pic" onClick={() => setEditProf(true)}><ProfileBadge profile={prof} name={me?.name || ""} size={26} /></button>}<AudioControls /></div>
      <FreeBadge compact />
      {room.bidTickerOn !== false && <BidTicker s={state} />}
      <div className="hand-board" data-testid="hand-board">
        {[0, 1, 2, 3, 4].map((i) => state.board[i] ? <PlayingCard key={i} card={state.board[i]} w={52} highlight={handFx.best.has(state.board[i])} dim={handFx.hasBest && !handFx.best.has(state.board[i])} /> : <div key={i} className="card-slot" style={{ width: 52, height: 73 }} />)}
      </div>
      <div className="hand-pot">POT <b>{state.pot.toLocaleString()}</b></div>
      {state.phase === "showdown" && state.summary && (
        <div className={"hand-result" + (state.summary.winners.some((w) => w.seat === state.youSeat) ? " you-won" : "")} data-testid="hand-result">
          {winnerCallouts(state, state.youSeat).join(" · ")}
        </div>
      )}

      <div className="hand-stage">
        <div className={"peek-zone" + (revealed ? " revealed" : "")} data-testid="hole-cards" data-revealed={revealed ? "1" : "0"} data-locked={locked ? "1" : "0"}
          onPointerDown={goBlind ? () => setGoBlind(false) : onDown} onPointerMove={onMove} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}
          onContextMenu={(e) => e.preventDefault()}>
          {me && me.hole.length === 2 ? (
            <div className={"fan" + (handFx.active && handFx.winners.has(state.youSeat) && !handFx.hasBest ? " win-glow" : "")} style={{ ["--peel" as any]: peel }}>
              {me.hole.map((c, i) => (
                <div key={i} className={"fan-card fc" + i}>
                  <div className="fan-shadow" />
                  <div className="fan-face"><PlayingCard card={c} w={112} bigIndex highlight={handFx.best.has(c)} dim={handFx.hasBest && !handFx.best.has(c)} /></div>
                  <div className="fan-back"><PlayingCard faceDown w={112} /></div>
                </div>
              ))}
              {!revealed && <div className="fan-thumbhint" aria-hidden="true">👍</div>}
            </div>
          ) : <div className="no-cards">{me?.busted ? "You're busted!" : state.phase === "showdown" || state.phase === "waiting" ? "Waiting for the next deal…" : "Sitting this hand out"}</div>}
          {hint && <div className="peek-hint" data-testid="peek-hint">Hold cards to peek</div>}
        </div>
        <div className="peek-side">
          <button className={"lock-toggle" + (locked ? " on" : "")} data-testid="btn-lock" aria-pressed={locked}
            onClick={() => { sfx.unlock(); setLocked((l) => { if (l) sfx.setDown(); else sfx.flick(); return !l; }); }}>
            {locked ? "🔒 Locked Open" : "🔓 Lock Open"}
          </button>
          <div className="peek-caption">{revealed ? "Release to hide" : "Hold or slide up to peek"}</div>
        </div>
      </div>

      <div className="hand-info">
        <span className="hand-stack-chips">{me && !me.busted && <SeatChipStack amount={me.stack} size="md" hero />}</span><span>Stack <b data-testid="my-stack">{me ? me.stack.toLocaleString() : "—"}</b></span>
        <span className="hint" data-testid="hand-hint">{me?.folded ? "Folded" : revealed && state.hint ? state.hint : state.hint ? "Hand hidden" : ""}</span>
        {me?.bet ? <span>In: <b>{me.bet}</b></span> : null}
      </div>
      {coachTip && <div className={"coach-tip " + coachTip.tone} data-testid="coach-tip"><b>💡 {coachTip.badge}:</b> {coachTip.text}</div>}
      <div className="hand-actions">
        {myTurn ? <ActionBar legal={state.legal!} send={send} big /> : (
          <div className="hand-wait">
            <div className="status" data-testid="hand-status">{statusText(state)}</div>
            {me?.busted && <button className="big-btn" data-testid="btn-rebuy" onClick={() => { aoa.playTokenDrop(); send({ t: "rebuy" }); }}>Free Rebuy ({state.startingStack.toLocaleString()} Acid Chips)</button>}
            <EmoteBar send={send} />
          </div>
        )}
      </div>
      {state && room && state.phase === "waiting" && (room.freeSeats > 0 || (room.pubBots ?? 0) > 0) && <PubBotBar room={room} send={send} compact where="hand" />}
      <AfkLayer s={state} room={room as AfkRoom} send={send} where="hand" />
      <EmojiFab send={send} enabled={room.emojiOn !== false && state.youSeat >= 0} blindPill={state.youSeat >= 0 ? { on: localBlind || isBlind, onToggle: () => { if (localBlind || isBlind) { setGoBlind(false); if (isBlind) send({ t: "peekCards" }); } else setGoBlind(true); } } : null} />
      {editProf && <ProfileEditor value={prof} name={me?.name || ""} onChange={applyProfile} onClose={() => setEditProf(false)} />}
      {error && <div className="toast">{error}</div>}
    </div>
  );
}

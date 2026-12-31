import { useEffect, useRef, useState, type ReactNode } from "react";
import { sfx } from "../audio/sfx";
import { voiceSlots, SLOTS, SLOT_LABEL, CHARACTERS, CHARACTER_LABEL } from "../audio/voiceSlots";
import { setFourColour, useFourColour } from "./Card";
import { FreeBadge, Logo } from "./Badge";
import { CheatSheetButton } from "./CheatSheet";
import { hearth } from "../audio/hearth";
import { aoa } from "../audio/aoa";

function useAudio() {
  const [, f] = useState(0);
  useEffect(() => {
    const u1 = sfx.subscribe(() => f((x) => x + 1));
    const u2 = aoa.subscribe(() => f((x) => x + 1));
    return () => { u1(); u2(); };
  }, []);
  return sfx.s;
}
function useHearth() { const [, f] = useState(0); useEffect(() => hearth.subscribe(() => f((x) => x + 1)), []); return hearth.s; }
function useVoice() { const [, f] = useState(0); useEffect(() => voiceSlots.subscribe(() => f((x) => x + 1)), []); return voiceSlots.cfg; }

/** Kept exported for backwards compatibility if referenced. */
export function HearthButton() {
  const h = useHearth();
  return <button className={"ibtn hearth-btn" + (h.hearthOn ? "" : " off")} onClick={() => hearth.set({ hearthOn: !h.hearthOn })} title={h.hearthOn ? "Pub hearth crackle: on" : "Pub hearth crackle: off"} aria-pressed={h.hearthOn} data-testid="btn-hearth">{h.hearthOn ? "🔥" : "🪵"}</button>;
}

/** Single compact top-right 🔊/🔇 pill that pops open volume slider + music + hearth + fairground toggles. */
export function AudioControls() {
  const a = useAudio();
  const h = useHearth();
  const [open, setOpen] = useState(false);
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const popRef = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState<{ top: number; left: number }>({ top: 52, left: 8 });

  const muted = !a.sfxOn || a.volume <= 0.001;
  const pct = muted ? 0 : Math.round(a.volume * 100);

  const place = () => {
    const el = btnRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const vw = document.documentElement.clientWidth || window.innerWidth;
    const vh = document.documentElement.clientHeight || window.innerHeight;
    const pw = 244, ph = 240;
    const left = Math.min(vw - pw - 8, Math.max(8, r.right - pw));
    let top = r.bottom + 8;
    if (top + ph > vh - 8 && r.top - ph - 8 >= 8) top = r.top - ph - 8;
    setPos({ top: Math.round(top), left: Math.round(left) });
  };

  useEffect(() => {
    if (!open) return;
    place();
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node | null;
      if (popRef.current?.contains(t) || btnRef.current?.contains(t)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", place);
    };
  }, [open]);

  return (
    <div className="audio" data-testid="audio-controls">
      <button
        ref={btnRef}
        type="button"
        className={"ibtn aoa-vol-pill" + (muted ? " off" : "")}
        onClick={() => { sfx.unlock(); aoa.unlock(); setOpen((o) => !o); }}
        title={muted ? "Sound muted — tap for volume" : `Volume ${pct}% — tap to adjust`}
        aria-label={muted ? "Sound muted — tap for volume" : `Volume ${pct}%`}
        aria-haspopup="dialog"
        aria-expanded={open}
        data-testid="btn-volume-pill"
      >
        {muted ? "🔇" : "🔊"}
      </button>
      {open && (
        <div
          ref={popRef}
          role="dialog"
          aria-label="Sound & Volume"
          data-testid="volume-popover"
          style={{
            position: "fixed",
            top: pos.top,
            left: pos.left,
            zIndex: 10090,
            width: 244,
            maxWidth: "calc(100vw - 16px)",
            background: "rgba(15,20,30,.96)",
            color: "#f7f7fb",
            border: "1.5px solid rgba(255,213,79,.65)",
            borderRadius: 14,
            padding: "12px 13px",
            boxShadow: "0 12px 32px rgba(0,0,0,.62)",
            display: "flex",
            flexDirection: "column",
            gap: 9,
            fontSize: 13,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <b style={{ color: "#ffe699" }}>🔊 Volume</b>
            <button
              type="button"
              className="mini"
              data-testid="btn-sfx"
              onClick={() => { sfx.unlock(); sfx.set({ sfxOn: !a.sfxOn }); }}
            >
              {a.sfxOn ? "Mute" : "Unmute"}
            </button>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={pct}
              data-testid="volume-slider"
              aria-label="Master volume"
              style={{ flex: 1, accentColor: "#ffd54f" }}
              onChange={(e) => {
                const v = Number(e.target.value) / 100;
                sfx.unlock();
                sfx.set({ volume: v, sfxOn: v > 0 });
              }}
            />
            <span style={{ minWidth: 34, textAlign: "right", fontWeight: 700, color: "#ffd54f", fontSize: 12 }}>{pct}%</span>
          </div>
          <label className="row" style={{ justifyContent: "space-between" }}>
            <span>🎵 Background music</span>
            <input type="checkbox" checked={a.musicOn} data-testid="toggle-music" onChange={(e) => { sfx.unlock(); sfx.set({ musicOn: e.target.checked }); }} />
          </label>
          {a.musicOn && (
            <div style={{ display: "flex", gap: 6 }}>
              <button
                type="button"
                className="mini"
                style={{ flex: 1, background: a.musicStyle === "saloon" ? "#ffd54f" : undefined, color: a.musicStyle === "saloon" ? "#14120c" : undefined }}
                onClick={() => { sfx.unlock(); sfx.set({ musicStyle: "saloon" }); }}
              >
                🎹 Saloon Piano
              </button>
              <button
                type="button"
                className="mini"
                style={{ flex: 1, background: a.musicStyle === "lounge" ? "#ffd54f" : undefined, color: a.musicStyle === "lounge" ? "#14120c" : undefined }}
                onClick={() => { sfx.unlock(); sfx.set({ musicStyle: "lounge" }); }}
              >
                🎷 Lounge
              </button>
            </div>
          )}
          <label className="row" style={{ justifyContent: "space-between" }}>
            <span>🔥 Pub hearth crackle</span>
            <input type="checkbox" checked={h.hearthOn} data-testid="toggle-hearth" onChange={(e) => hearth.set({ hearthOn: e.target.checked })} />
          </label>
          <label className="row" style={{ justifyContent: "space-between" }}>
            <span>🎡 Fairground ambience</span>
            <input type="checkbox" checked={aoa.fairOn} data-testid="toggle-fairground" onChange={(e) => { aoa.unlock(); aoa.setFairground({ fairOn: e.target.checked }); }} />
          </label>
        </div>
      )}
    </div>
  );
}

import { AdditionsToggles } from "../additions/AdditionsToggles";
export function SettingsDrawer({ onClose, extra }: { onClose: () => void; extra?: ReactNode }) {
  const v = useVoice(); const four = useFourColour(); const h = useHearth(); const a = useAudio();
  return (
    <div className="drawer-bg" onClick={onClose}>
      <div className="drawer" onClick={(e) => e.stopPropagation()} data-testid="settings-drawer">
        <div className="drawer-head"><b>⚙️ Settings & Owner Tools</b><button className="ibtn" onClick={onClose}>✕</button></div>
        <label className="row"><input type="checkbox" checked={four} onChange={(e) => setFourColour(e.target.checked)} /> Four-colour deck (♦ blue, ♣ green)</label>
        {extra}
        <h4>🔊 Audio</h4>
        <label className="row"><input type="checkbox" checked={a.sfxOn} onChange={(e) => { sfx.unlock(); sfx.set({ sfxOn: e.target.checked }); }} data-testid="set-sfx" /> 🔊 Sound effects</label>
        <label className="row"><input type="checkbox" checked={a.musicOn} onChange={(e) => { sfx.unlock(); sfx.set({ musicOn: e.target.checked }); }} data-testid="set-music" /> 🎵 Saloon piano / lounge loop</label>
        <label className="row"><input type="checkbox" checked={h.hearthOn} onChange={(e) => hearth.set({ hearthOn: e.target.checked })} data-testid="set-hearth" /> 🔥 Cosy Pub Hearth ambience (fire crackle)</label>
        <AdditionsToggles />
        <label className="row dial">🔥 Hearth volume: <b>{Math.round(h.hearthVol * 100)}%</b><input type="range" min={0} max={1} step={0.05} value={h.hearthVol} onChange={(e) => hearth.set({ hearthVol: Number(e.target.value) })} aria-label="Hearth volume" data-testid="set-hearth-vol" /></label>
        <label className="row"><input type="checkbox" checked={aoa.fairOn} onChange={(e) => { aoa.unlock(); aoa.setFairground({ fairOn: e.target.checked }); }} data-testid="set-fairground" /> 🎡 Subtle seaside fairground ambience</label>
        <label className="row dial">🎡 Fairground volume: <b>{Math.round(aoa.fairVol * 100)}%</b><input type="range" min={0} max={1} step={0.05} value={aoa.fairVol} onChange={(e) => aoa.setFairground({ fairVol: Number(e.target.value) })} aria-label="Fairground volume" data-testid="set-fairground-vol" /></label>
        <p className="muted small">The hearth has its own switch and volume, separate from the music and sound effects — mute the soundtrack to play your own music and the fire keeps crackling.</p>
        <h4>🎙️ Voice-lap trigger slots</h4>
        <p className="muted">Speech bubbles now — real voice clips drop straight into these slots later.</p>
        <div className="grid2">{SLOTS.map((s) => <label key={s} className="row"><input type="checkbox" checked={v.enabled[s]} onChange={(e) => voiceSlots.setSlot(s, e.target.checked)} /> {SLOT_LABEL[s]} <code>{s}</code></label>)}</div>
        <h4>Characters</h4>
        <div className="grid2">{CHARACTERS.map((c) => <label key={c} className="row"><input type="checkbox" checked={v.chars[c]} onChange={(e) => voiceSlots.setChar(c, e.target.checked)} /> {CHARACTER_LABEL[c]}</label>)}</div>
        <label className="row dial">Cooldown per line: <b>{v.cooldownSec}s</b><input type="range" min={2} max={30} value={v.cooldownSec} onChange={(e) => voiceSlots.setCooldown(Number(e.target.value))} /></label>
        <label className="row dial">Max lines per hand: <b>{v.maxPerHand}</b><input type="range" min={0} max={6} value={v.maxPerHand} onChange={(e) => voiceSlots.setMaxPerHand(Number(e.target.value))} /></label>
        <FreeBadge />
        <p className="muted small">Perpoker Face is part of Arcades on Acid and uses free play-money Acid Chips only. There is no real money, no deposits and no cash-outs. Chips have no value.</p>
        {/* Save to Contacts (27 Dec 2026, JS47): plain native link to the inline vCard so iOS Safari opens Create New Contact. */}
        <button type="button" className="aoaContactLink" data-testid="menu-txt-friend" style={{ display: "flex", alignItems: "center", justifyContent: "center", width: "100%", minHeight: 48, borderRadius: 14, border: "2px solid #7cf06b", background: "#0d4d2b", color: "#fff", fontWeight: 900, fontSize: 17, margin: "8px 0", cursor: "pointer" }}>💬 Txt a friend · QR</button>
        <a className="aoaContactLink" href="/arcades-on-acid.vcf" data-testid="settings-save-contact" style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: 46, margin: "10px 0 4px", borderRadius: 14, border: "2px solid #ffd54f", background: "rgba(255,255,255,.08)", color: "#fff", fontWeight: 900, fontSize: 17, textDecoration: "none", touchAction: "manipulation" }}>📇 Save to Contacts</a>
      </div>
    </div>
  );
}

export function TopBar({ right, settingsExtra }: { right?: ReactNode; settingsExtra?: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <header className="topbar">
      <Logo />
      <FreeBadge compact />
      <div className="topbar-right">{right}<CheatSheetButton /><AudioControls /><button className="ibtn" onClick={() => setOpen(true)} title="Settings" data-testid="btn-settings">⚙️</button></div>
      {open && <SettingsDrawer onClose={() => setOpen(false)} extra={settingsExtra} />}
    </header>
  );
}

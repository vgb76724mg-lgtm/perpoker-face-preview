import { useEffect, useState, type ReactNode } from "react";
import { sfx } from "../audio/sfx";
import { voiceSlots, SLOTS, SLOT_LABEL, CHARACTERS, CHARACTER_LABEL } from "../audio/voiceSlots";
import { setFourColour, useFourColour } from "./Card";
import { FreeBadge, Logo } from "./Badge";
import { CheatSheetButton } from "./CheatSheet";
import { hearth } from "../audio/hearth";
import { aoa } from "../audio/aoa";
import { FairgroundButton } from "./FairgroundButton";

function useAudio() { const [, f] = useState(0); useEffect(() => sfx.subscribe(() => f((x) => x + 1)), []); return sfx.s; }
function useHearth() { const [, f] = useState(0); useEffect(() => hearth.subscribe(() => f((x) => x + 1)), []); return hearth.s; }
function useVoice() { const [, f] = useState(0); useEffect(() => voiceSlots.subscribe(() => f((x) => x + 1)), []); return voiceSlots.cfg; }

/** v1.7 quick toggle for the Cosy Pub Hearth ambience (independent of music + SFX). */
export function HearthButton() {
  const h = useHearth();
  return <button className={"ibtn hearth-btn" + (h.hearthOn ? "" : " off")} onClick={() => hearth.set({ hearthOn: !h.hearthOn })} title={h.hearthOn ? "Pub hearth crackle: on" : "Pub hearth crackle: off"} aria-pressed={h.hearthOn} data-testid="btn-hearth">{h.hearthOn ? "🔥" : "🪵"}</button>;
}

export function AudioControls() {
  const a = useAudio();
  return (
    <div className="audio" data-testid="audio-controls">
      <button className={"ibtn" + (a.sfxOn ? "" : " off")} onClick={() => { sfx.unlock(); sfx.set({ sfxOn: !a.sfxOn }); }} title="Sound effects" data-testid="btn-sfx">{a.sfxOn ? "🔊" : "🔇"}</button>
      <button className={"ibtn" + (a.musicOn ? "" : " off")} onClick={() => { sfx.unlock(); sfx.set({ musicOn: !a.musicOn }); }} title="Music">🎵</button>
      <input className="vol" type="range" min={0} max={1} step={0.05} value={a.volume} onChange={(e) => sfx.set({ volume: Number(e.target.value) })} aria-label="Volume" />
      <HearthButton />
      <FairgroundButton />
    </div>
  );
}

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
        <label className="row"><input type="checkbox" checked={a.musicOn} onChange={(e) => { sfx.unlock(); sfx.set({ musicOn: e.target.checked }); }} data-testid="set-music" /> 🎵 Lounge music loop</label>
        <label className="row"><input type="checkbox" checked={h.hearthOn} onChange={(e) => hearth.set({ hearthOn: e.target.checked })} data-testid="set-hearth" /> 🔥 Cosy Pub Hearth ambience (fire crackle)</label>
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

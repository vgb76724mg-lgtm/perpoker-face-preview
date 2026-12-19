import { useEffect, useState } from "react";
// OLL-344: the yellow FREE PLAY-MONEY pill is smaller now and disappears after 30 minutes of play on this phone.
const PLAY_MS_KEY = "perpoker_play_ms";
const HIDE_AFTER_MS = 30 * 60 * 1000;
function readPlayMs() { try { return Number(localStorage.getItem(PLAY_MS_KEY)) || 0; } catch { return 0; } }
export function FreeBadge({ compact = false }: { compact?: boolean }) {
  const [hidden, setHidden] = useState(() => readPlayMs() >= HIDE_AFTER_MS);
  useEffect(() => {
    if (hidden) return;
    let last = Date.now();
    const tick = () => {
      const now = Date.now();
      const add = document.visibilityState === "visible" ? Math.min(now - last, 60000) : 0;
      last = now;
      const total = readPlayMs() + add;
      try { localStorage.setItem(PLAY_MS_KEY, String(total)); } catch { /* ignore */ }
      if (total >= HIDE_AFTER_MS) setHidden(true);
    };
    const id = window.setInterval(tick, 15000);
    return () => { tick(); window.clearInterval(id); };
  }, [hidden]);
  if (hidden) return null;
  return <div className={"free-badge" + (compact ? " compact" : "")} data-testid="free-badge">{compact ? "FREE PLAY-MONEY · NO REAL MONEY" : "FREE PLAY-MONEY CHIPS · NO REAL MONEY"}</div>;
}
export function Logo({ size = 22 }: { size?: number }) {
  return <div className="logo" style={{ fontSize: size }}><span className="logo-chip">♠</span> Perpoker <b>Face</b></div>;
}

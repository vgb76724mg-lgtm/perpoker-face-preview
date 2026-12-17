import { useState } from "react";
import { BOT_STYLE, HUMAN_COLORS } from "../lib/bots";

// v1.1: real Perp Boy caricature head crops in public/avatars/<botKey>.png, shown inside a circular gold-rimmed medallion.
// If a portrait file isn't on disk (e.g. Trump has no caricature portrait yet), a clean original SVG badge is drawn instead.
export const PORTRAITS: Record<string, string> = { oldbo: "/avatars/oldbo.png", kim: "/avatars/kim.png", prichard: "/avatars/prichard.png", karen: "/avatars/karen.png", tinfoil: "/avatars/tinfoil.png" };

function TrumpFallback() {
  return (
    <svg viewBox="0 0 100 100" className="avatar-fallback" aria-hidden="true">
      <rect width="100" height="100" fill="#f6a23a" />
      <path d="M22 96 Q26 70 50 68 Q74 70 78 96Z" fill="#1d2a55" />
      <path d="M46 70 L50 96 L54 70Z" fill="#fff" /><path d="M48 72 L52 72 L53 94 L50 98 L47 94Z" fill="#c62828" />
      <ellipse cx="50" cy="46" rx="22" ry="25" fill="#f2b26b" />
      <path d="M26 40 Q24 16 50 15 Q78 14 76 34 Q70 24 58 27 Q44 30 34 24 Q30 32 30 42Z" fill="#f6d36b" />
      <circle cx="42" cy="45" r="2.6" fill="#2b2b2b" /><circle cx="58" cy="45" r="2.6" fill="#2b2b2b" />
      <path d="M40 39 L46 40 M54 40 L60 39" stroke="#b8862f" strokeWidth="2" strokeLinecap="round" />
      <path d="M44 58 Q50 55 56 58" stroke="#9c5a2a" strokeWidth="2.2" fill="none" strokeLinecap="round" />
    </svg>
  );
}

export function Avatar({ botKey, name, seat, size = 52, active = false }: { botKey?: string; name: string; seat: number; size?: number; active?: boolean }) {
  const st = botKey ? BOT_STYLE[botKey] : undefined;
  const color = st?.color || HUMAN_COLORS[seat % HUMAN_COLORS.length];
  const glyph = st?.avatar || name.slice(0, 1).toUpperCase();
  const [failed, setFailed] = useState(false);
  const src = botKey ? PORTRAITS[botKey] : undefined;
  const showImg = !!src && !failed;
  const showTrump = botKey === "trump" && !showImg;
  return (
    <div className={"avatar" + (active ? " active" : "") + (showImg || showTrump ? " portrait" : "")} data-portrait={showImg ? botKey : showTrump ? "trump-svg" : "none"} style={{ width: size, height: size, background: "radial-gradient(circle at 35% 30%, " + color + "ee, " + color + "88 70%)", fontSize: st ? size * 0.5 : size * 0.45 }} title={st ? name + " — " + st.tagline : name}>
      {showImg ? <img src={src} alt={name} draggable={false} onError={() => setFailed(true)} /> : showTrump ? <TrumpFallback /> : <span>{glyph}</span>}
    </div>
  );
}

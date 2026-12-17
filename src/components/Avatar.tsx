import { useState } from "react";
import { BOT_STYLE, HUMAN_COLORS } from "../lib/bots";

// v1.1: real Perp Boy caricature head crops in public/avatars/<botKey>.png, shown inside a circular gold-rimmed medallion.
// If a portrait file isn't on disk, the emoji/initial badge is shown instead.
export const PORTRAITS: Record<string, string> = { oldbo: "/avatars/oldbo.png", kim: "/avatars/kim.png", prichard: "/avatars/prichard.png", macron: "/avatars/macron.png", karen: "/avatars/karen.png", tinfoil: "/avatars/tinfoil.png" };

export function Avatar({ botKey, name, seat, size = 52, active = false }: { botKey?: string; name: string; seat: number; size?: number; active?: boolean }) {
  const st = botKey ? BOT_STYLE[botKey] : undefined;
  const color = st?.color || HUMAN_COLORS[seat % HUMAN_COLORS.length];
  const glyph = st?.avatar || name.slice(0, 1).toUpperCase();
  const [failed, setFailed] = useState(false);
  const src = botKey ? PORTRAITS[botKey] : undefined;
  const showImg = !!src && !failed;
  return (
    <div className={"avatar" + (active ? " active" : "") + (showImg ? " portrait" : "")} data-portrait={showImg ? botKey : "none"} style={{ width: size, height: size, background: "radial-gradient(circle at 35% 30%, " + color + "ee, " + color + "88 70%)", fontSize: st ? size * 0.5 : size * 0.45 }} title={st ? name + " — " + st.tagline : name}>
      {showImg ? <img src={src} alt={name} draggable={false} onError={() => setFailed(true)} /> : <span>{glyph}</span>}
    </div>
  );
}

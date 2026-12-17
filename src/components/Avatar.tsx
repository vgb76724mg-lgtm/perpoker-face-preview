import { BOT_STYLE, HUMAN_COLORS } from "../lib/bots";
export function Avatar({ botKey, name, seat, size = 52, active = false }: { botKey?: string; name: string; seat: number; size?: number; active?: boolean }) {
  const st = botKey ? BOT_STYLE[botKey] : undefined;
  const color = st?.color || HUMAN_COLORS[seat % HUMAN_COLORS.length];
  const glyph = st?.avatar || name.slice(0, 1).toUpperCase();
  return (
    <div className={"avatar" + (active ? " active" : "")} style={{ width: size, height: size, background: "radial-gradient(circle at 35% 30%, " + color + "ee, " + color + "88 70%)", borderColor: active ? "#ffd600" : "#fff", fontSize: st ? size * 0.5 : size * 0.45 }} title={st ? name + " — " + st.tagline : name}>
      <span>{glyph}</span>
    </div>
  );
}

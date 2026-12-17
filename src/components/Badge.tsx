export function FreeBadge({ compact = false }: { compact?: boolean }) {
  return <div className={"free-badge" + (compact ? " compact" : "")} data-testid="free-badge">{compact ? "FREE PLAY-MONEY · NO REAL MONEY" : "FREE PLAY-MONEY CHIPS · NO REAL MONEY"}</div>;
}
export function Logo({ size = 22 }: { size?: number }) {
  return <div className="logo" style={{ fontSize: size }}><span className="logo-chip">♠</span> Perpoker <b>Face</b></div>;
}

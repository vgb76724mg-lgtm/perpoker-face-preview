// Perpoker additions (24 Dec 2026, JS47) — escape hatches banked 19 Dec 2026 from Gavin's iPhone X-flow recording.
// /tv on a phone: "← Play on This Phone" -> /play.  /hand (Join a TV Game): "← Play Solo" -> /play.
export function TvPhoneEscape() {
  return <a className="escape-btn tv-phone-escape" href="/play" data-testid="tv-play-phone">← Play on This Phone</a>;
}
export function HandSoloEscape({ floating = false }: { floating?: boolean }) {
  return <a className={"escape-btn hand-solo-escape" + (floating ? " floating" : "")} href="/play" data-testid="hand-play-solo">← Play Solo</a>;
}

// Perpoker additions (24 Dec 2026, JS47) — grumpy old British shopkeeper / pub landlord caricature.
// Banked 20 Dec 2026: 100% original face, outfit and artwork (zero Open All Hours / Ronnie Barker likeness),
// swaps between a suspicious scowl and a wide-eyed shocked gasp on all-ins, big swings and till triggers.
// Self-contained layer: remove <ShopLandlord/> from the routes to take it out. Tap him to hear a grumble (visual only otherwise).
import { useEffect, useRef, useState } from "react";
import type { TableState } from "../lib/types";

type Mood = "scowl" | "gasp" | "smug";

export function ShopLandlord({ s, compact = false }: { s: TableState; compact?: boolean }) {
  const [mood, setMood] = useState<Mood>("scowl");
  const [line, setLine] = useState<string | null>(null);
  const lastKey = useRef("");
  const timer = useRef<number | undefined>(undefined);
  // Trigger on all-ins and on big swings at showdown (a pot worth 12+ big blinds).
  const allInNow = s.seats.some((p) => p && p.allIn && p.inHand && !p.folded) && s.phase !== "showdown" && s.phase !== "waiting";
  const bigWin = s.phase === "showdown" && !!s.summary && s.summary.winners.some((w) => w.amount >= s.bigBlind * 12);
  const busted = s.phase === "showdown" && !!s.summary && s.summary.events.some((e) => e.kind === "bustOut");
  useEffect(() => {
    const key = s.handNo + ":" + (allInNow ? "A" : "") + (bigWin ? "W" : "") + (busted ? "B" : "");
    if (key === lastKey.current) return;
    const prev = lastKey.current; lastKey.current = key;
    if (allInNow && !prev.endsWith("A") && prev.split(":")[0] === String(s.handNo)) react("gasp", "All in?! Steady on!");
    else if (busted) react("gasp", "Somebody's cleaned out!");
    else if (bigWin) react("smug", "Ka-ching! Mind the till.");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.handNo, allInNow, bigWin, busted]);
  const react = (m: Mood, text: string) => {
    setMood(m); setLine(text);
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => { setMood("scowl"); setLine(null); }, 3800);
  };
  useEffect(() => () => { if (timer.current) window.clearTimeout(timer.current); }, []);
  const w = compact ? 58 : 92;
  return (
    <div className={"shop-landlord mood-" + mood + (compact ? " compact" : "")} data-testid="shop-landlord" data-mood={mood} aria-hidden="false"
      onClick={() => react(mood === "scowl" ? "gasp" : "scowl", mood === "scowl" ? "Eh? Who's counting?" : "I've got me eye on you.")}>
      {line && <div className="shop-landlord-bubble" data-testid="shop-landlord-bubble">{line}</div>}
      <svg viewBox="0 0 120 150" width={w} height={w * 1.25} role="img" aria-label="Grumpy shopkeeper">
        <defs>
          <linearGradient id="slSkin" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#f1c9a5" /><stop offset="1" stopColor="#d9a27e" /></linearGradient>
          <linearGradient id="slCoat" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#b8966a" /><stop offset="1" stopColor="#7d5e3a" /></linearGradient>
        </defs>
        {/* shoulders + brown shop coat */}
        <path d="M14 150 Q16 112 40 104 L80 104 Q104 112 106 150 Z" fill="url(#slCoat)" stroke="#3b2a18" strokeWidth="2" />
        <path d="M48 104 L60 124 L72 104 Z" fill="#f4efe3" stroke="#3b2a18" strokeWidth="1.5" />
        <path d="M56 112 L64 112 L66 140 L60 146 L54 140 Z" fill="#5b2a2a" />
        {/* apron */}
        <path d="M36 122 L84 122 L88 150 L32 150 Z" fill="#e8e2d0" stroke="#6b5a40" strokeWidth="1.5" opacity="0.95" />
        <text x="60" y="142" textAnchor="middle" fontSize="9" fontFamily="Georgia, serif" fontWeight="bold" fill="#6b5a40">TILL</text>
        {/* neck + ears */}
        <rect x="50" y="88" width="20" height="20" rx="6" fill="#d9a27e" />
        <ellipse cx="27" cy="62" rx="7" ry="10" fill="#e2ad8a" stroke="#9c6b4c" strokeWidth="1.5" />
        <ellipse cx="93" cy="62" rx="7" ry="10" fill="#e2ad8a" stroke="#9c6b4c" strokeWidth="1.5" />
        {/* head: long, jowly */}
        <path d="M30 50 Q30 20 60 18 Q90 20 90 50 Q92 80 78 94 Q60 104 42 94 Q28 80 30 50 Z" fill="url(#slSkin)" stroke="#9c6b4c" strokeWidth="2" />
        {/* bald crown shine + side wisps */}
        <ellipse cx="56" cy="30" rx="16" ry="6" fill="#fff" opacity="0.18" />
        <path d="M30 52 Q22 40 30 30 Q28 44 34 50 Z" fill="#cfc8bd" />
        <path d="M90 52 Q98 40 90 30 Q92 44 86 50 Z" fill="#cfc8bd" />
        {/* brows */}
        {mood === "gasp" ? (
          <g stroke="#5a4a3a" strokeWidth="4" strokeLinecap="round"><path d="M36 44 Q45 36 54 42" fill="none" /><path d="M66 42 Q75 36 84 44" fill="none" /></g>
        ) : (
          <g stroke="#5a4a3a" strokeWidth="4.5" strokeLinecap="round"><path d="M35 44 L55 50" /><path d="M65 50 L85 44" /></g>
        )}
        {/* eyes behind half-moon specs */}
        {mood === "gasp" ? (
          <g><circle cx="46" cy="58" r="7" fill="#fff" stroke="#333" strokeWidth="1.2" /><circle cx="74" cy="58" r="7" fill="#fff" stroke="#333" strokeWidth="1.2" /><circle cx="46" cy="58" r="2.6" fill="#2b3a4a" /><circle cx="74" cy="58" r="2.6" fill="#2b3a4a" /></g>
        ) : (
          <g><ellipse cx="46" cy="58" rx="6" ry="3.6" fill="#fff" stroke="#333" strokeWidth="1.2" /><ellipse cx="74" cy="58" rx="6" ry="3.6" fill="#fff" stroke="#333" strokeWidth="1.2" /><circle cx="47" cy="58" r="2.4" fill="#2b3a4a" /><circle cx="75" cy="58" r="2.4" fill="#2b3a4a" /></g>
        )}
        <g fill="none" stroke="#b08d57" strokeWidth="1.8"><path d="M38 58 A8 8 0 0 0 54 58" /><path d="M66 58 A8 8 0 0 0 82 58" /><path d="M54 56 L66 56" /><path d="M38 56 L31 52" /><path d="M82 56 L89 52" /></g>
        {/* big nose */}
        <path d="M60 54 Q55 70 52 76 Q60 82 68 76 Q65 70 60 54" fill="#e0a683" stroke="#9c6b4c" strokeWidth="1.5" />
        <circle cx="55" cy="77" r="1.3" fill="#8a5a3c" /><circle cx="65" cy="77" r="1.3" fill="#8a5a3c" />
        {/* thin grey moustache-free, but jowl lines */}
        <path d="M40 70 Q42 84 48 90" fill="none" stroke="#b8825f" strokeWidth="1.2" opacity="0.7" />
        <path d="M80 70 Q78 84 72 90" fill="none" stroke="#b8825f" strokeWidth="1.2" opacity="0.7" />
        {/* mouth */}
        {mood === "gasp" ? <ellipse cx="60" cy="89" rx="7" ry="8" fill="#5a1f1f" stroke="#7a3a2a" strokeWidth="1.5" />
          : mood === "smug" ? <path d="M48 88 Q60 94 73 86" fill="none" stroke="#7a3a2a" strokeWidth="2.6" strokeLinecap="round" />
          : <path d="M47 90 Q60 84 73 90" fill="none" stroke="#7a3a2a" strokeWidth="2.6" strokeLinecap="round" />}
        {/* pencil behind ear */}
        <path d="M92 46 L100 36" stroke="#e0b020" strokeWidth="3" strokeLinecap="round" />
      </svg>
      <div className="shop-landlord-tag">Shopkeeper</div>
    </div>
  );
}

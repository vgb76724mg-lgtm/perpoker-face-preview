// v1.1 table dressing: subtle gold "Q" watermark, "PATRIOTS & HIGH ROLLERS" felt arc lettering and small "odd Flag" enamel pins.
// All original inline SVG.

export function FeltDecor({ big = false }: { big?: boolean }) {
  return (
    <svg className="felt-decor" viewBox="0 0 1000 620" preserveAspectRatio="none" aria-hidden="true" data-testid="felt-decor">
      <defs>
        <path id="pf-arc-top" d="M 150 330 A 350 215 0 0 1 850 330" />
        <path id="pf-arc-bottom" d="M 170 330 A 330 200 0 0 0 830 330" />
        <radialGradient id="pf-q-glow" cx="50%" cy="50%" r="50%"><stop offset="0%" stopColor="#ffd76a" stopOpacity="0.9" /><stop offset="100%" stopColor="#ffd76a" stopOpacity="0.55" /></radialGradient>
      </defs>
      {/* subtle ornate gold Q watermark behind the board */}
      <g className="felt-q" fill="none" stroke="url(#pf-q-glow)" opacity={big ? 0.2 : 0.18}>
        <circle cx="500" cy="318" r="150" strokeWidth="3" />
        <circle cx="500" cy="318" r="138" strokeWidth="1.2" strokeDasharray="2 7" />
        <text x="500" y="318" textAnchor="middle" dominantBaseline="central" fontFamily="Georgia, 'Times New Roman', serif" fontStyle="italic" fontWeight="700" fontSize="250" fill="#ffd76a" stroke="none">Q</text>
      </g>
      <text className="felt-arc" fill="#ffe9a8" opacity="0.34" fontFamily="Georgia, 'Times New Roman', serif" fontWeight="700" fontSize="30" letterSpacing="9">
        <textPath href="#pf-arc-top" startOffset="50%" textAnchor="middle">✦ PATRIOTS &amp; HIGH ROLLERS ✦</textPath>
      </text>
      <text className="felt-arc" fill="#ffe9a8" opacity="0.26" fontFamily="Georgia, 'Times New Roman', serif" fontWeight="700" fontSize="22" letterSpacing="7">
        <textPath href="#pf-arc-bottom" startOffset="50%" textAnchor="middle">PERPOKER FACE · FREE PLAY-MONEY</textPath>
      </text>
    </svg>
  );
}

/** Small enamel lapel pin: Union Jack (original simplified SVG). */
export function PinUK({ size = 26 }: { size?: number }) {
  return (
    <svg className="flag-pin" width={size} height={size * 0.72} viewBox="0 0 60 42" aria-label="Union Jack enamel pin" role="img">
      <defs><clipPath id="pin-uk-clip"><rect x="3" y="3" width="54" height="36" rx="5" /></clipPath></defs>
      <rect x="1" y="1" width="58" height="40" rx="7" fill="#d4af37" stroke="#6b4e0f" strokeWidth="1.5" />
      <g clipPath="url(#pin-uk-clip)">
        <rect x="3" y="3" width="54" height="36" fill="#1f3a8a" />
        <path d="M3 3 L57 39 M57 3 L3 39" stroke="#fff" strokeWidth="8" />
        <path d="M3 3 L57 39 M57 3 L3 39" stroke="#c8102e" strokeWidth="3" />
        <path d="M30 3 V39 M3 21 H57" stroke="#fff" strokeWidth="12" />
        <path d="M30 3 V39 M3 21 H57" stroke="#c8102e" strokeWidth="7" />
      </g>
      <rect x="3" y="3" width="54" height="36" rx="5" fill="none" stroke="#fff6" strokeWidth="1" />
      <ellipse cx="14" cy="9" rx="7" ry="2.5" fill="#fff" opacity="0.35" transform="rotate(-18 14 9)" />
    </svg>
  );
}

const STAR = "M0,-2.2 L0.65,-0.7 L2.2,-0.7 L0.95,0.25 L1.4,1.8 L0,0.85 L-1.4,1.8 L-0.95,0.25 L-2.2,-0.7 L-0.65,-0.7Z";
/** Small enamel lapel pin: Stars and Stripes (original simplified SVG). */
export function PinUS({ size = 26 }: { size?: number }) {
  const stars = [];
  for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) stars.push(<path key={r + "-" + c} d={STAR} transform={"translate(" + (7 + c * 4.4 + (r % 2) * 1.2) + " " + (6.5 + r * 4.2) + ") scale(0.62)"} fill="#fff" />);
  return (
    <svg className="flag-pin" width={size} height={size * 0.72} viewBox="0 0 60 42" aria-label="Stars and Stripes enamel pin" role="img">
      <defs><clipPath id="pin-us-clip"><rect x="3" y="3" width="54" height="36" rx="5" /></clipPath></defs>
      <rect x="1" y="1" width="58" height="40" rx="7" fill="#d4af37" stroke="#6b4e0f" strokeWidth="1.5" />
      <g clipPath="url(#pin-us-clip)">
        <rect x="3" y="3" width="54" height="36" fill="#fff" />
        {[0, 2, 4, 6, 8, 10, 12].map((i) => <rect key={i} x="3" y={3 + i * (36 / 13)} width="54" height={36 / 13} fill="#b22234" />)}
        <rect x="3" y="3" width="26" height={36 * 7 / 13} fill="#3c3b6e" />
        {stars}
      </g>
      <rect x="3" y="3" width="54" height="36" rx="5" fill="none" stroke="#fff6" strokeWidth="1" />
      <ellipse cx="14" cy="9" rx="7" ry="2.5" fill="#fff" opacity="0.3" transform="rotate(-18 14 9)" />
    </svg>
  );
}

export function RailPins({ big = false }: { big?: boolean }) {
  const s = big ? 34 : 24;
  return (
    <>
      <div className="rail-pin pin-left" data-testid="pin-uk" title="Odd flag pin"><PinUK size={s} /></div>
      <div className="rail-pin pin-right" data-testid="pin-us" title="Odd flag pin"><PinUS size={s} /></div>
    </>
  );
}

// v1.8: blinds kit — dark sunglasses over the portrait's eyes + a small white cane with red tip at the portrait corner.
export function BlindKit({ kind }: { kind: "sb" | "bb" | "play" }) {
  return (
    <span className={"blind-kit bk-" + kind} data-testid="blind-kit" data-blind-kind={kind} aria-hidden="true">
      <svg className="bk-glasses" viewBox="0 0 64 20" preserveAspectRatio="xMidYMid meet">
        <path d="M2 6 L14 4" stroke="#111" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M62 6 L50 4" stroke="#111" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M28 8 Q32 5.5 36 8" stroke="#111" strokeWidth="2.2" fill="none" strokeLinecap="round" />
        <rect x="6" y="4" width="22" height="14" rx="5" fill="#0b0b0f" stroke="#2b2b33" strokeWidth="1.4" />
        <rect x="36" y="4" width="22" height="14" rx="5" fill="#0b0b0f" stroke="#2b2b33" strokeWidth="1.4" />
        <path d="M10 7 L16 6" stroke="#ffffff" strokeOpacity=".55" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M40 7 L46 6" stroke="#ffffff" strokeOpacity=".55" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
      <svg className="bk-cane" viewBox="0 0 16 48">
        <path d="M9 3 L9 8 Q9 11 6 11 L5 11" stroke="#ffffff" strokeWidth="3.2" fill="none" strokeLinecap="round" />
        <path d="M9 6 L6.2 40" stroke="#111" strokeWidth="4.4" strokeLinecap="round" />
        <path d="M9 6 L6.2 40" stroke="#ffffff" strokeWidth="2.8" strokeLinecap="round" />
        <path d="M6.2 38 L5.6 45" stroke="#e53935" strokeWidth="3" strokeLinecap="round" />
      </svg>
    </span>
  );
}

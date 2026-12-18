// v1.5 Cosy British Pub Back-Room Backdrop — dark oak panelling, warm brass lamp glow, glowing hearthstone fireplace, and Itch (black Staffy with tan collar). 100% original SVG, zero trademarks.
import { useFuseBoard } from "./FuseBoard";

export function PubBackdrop({ big = false }: { big?: boolean }) {
  const fuse = useFuseBoard();
  if (fuse.theme !== "pub") return null;
  return (
    <div className={"pub-backdrop" + (big ? " big" : "")} data-testid="pub-backdrop" aria-hidden="true">
      {/* Dark oak wainscoting & warm overhead brass pub-lamp ambient glow */}
      <div className="pub-oak-wall" />
      <div className="pub-lamp-glow" />

      {/* Cosy hearthstone fireplace + Itch curled up on the woven rug */}
      <div className="pub-hearth-corner" data-testid="pub-hearth">
        <svg viewBox="0 0 260 190" className="pub-hearth-svg" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <radialGradient id="hearthGlow" cx="42%" cy="72%" r="55%">
              <stop offset="0%" stopColor="#ff9800" stopOpacity="0.55" />
              <stop offset="55%" stopColor="#e65100" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#000000" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="mantelWood" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#5d3a21" />
              <stop offset="50%" stopColor="#3e2413" />
              <stop offset="100%" stopColor="#26150a" />
            </linearGradient>
            <linearGradient id="stoneGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#5c534a" />
              <stop offset="100%" stopColor="#37312c" />
            </linearGradient>
            <radialGradient id="coalGlow" cx="50%" cy="65%" r="50%">
              <stop offset="0%" stopColor="#fff176" />
              <stop offset="45%" stopColor="#ff6f00" />
              <stop offset="100%" stopColor="#6a1b00" />
            </radialGradient>
          </defs>

          {/* Soft floor firelight pool */}
          <ellipse cx="115" cy="162" rx="115" ry="30" fill="url(#hearthGlow)" className="hearth-pool" />

          {/* Hearthstone surround */}
          <rect x="18" y="42" width="142" height="114" rx="6" fill="url(#stoneGrad)" stroke="#231d18" strokeWidth="2.5" />
          {/* Stone brick lines */}
          <g stroke="#29231e" strokeWidth="1.5" opacity="0.65">
            <line x1="18" y1="68" x2="160" y2="68" />
            <line x1="18" y1="96" x2="42" y2="96" /><line x1="136" y1="96" x2="160" y2="96" />
            <line x1="18" y1="124" x2="42" y2="124" /><line x1="136" y1="124" x2="160" y2="124" />
            <line x1="56" y1="42" x2="56" y2="68" /><line x1="118" y1="42" x2="118" y2="68" />
          </g>

          {/* Dark oak mantelpiece + brass candlestick & plain pewter tankard (no logos) */}
          <rect x="10" y="31" width="158" height="14" rx="4" fill="url(#mantelWood)" stroke="#1b0e06" strokeWidth="2" />
          <rect x="15" y="44" width="148" height="4" fill="#1b0e06" opacity="0.6" />
          {/* Brass candlestick */}
          <g transform="translate(34, 8)">
            <rect x="4" y="19" width="12" height="4" rx="1.5" fill="#d4a74a" />
            <rect x="8" y="10" width="4" height="10" fill="#b8892f" />
            <rect x="7" y="4" width="6" height="7" rx="1" fill="#f7eed7" />
            <ellipse cx="10" cy="2.5" rx="2.2" ry="3.5" fill="#ffd54f" className="flame-flicker" />
          </g>
          {/* Plain pewter mug */}
          <g transform="translate(124, 13)">
            <rect x="0" y="2" width="14" height="16" rx="2" fill="#8b9196" stroke="#454a4f" strokeWidth="1.2" />
            <path d="M14 5 Q20 5 20 10 Q20 15 14 15" fill="none" stroke="#6f757a" strokeWidth="2" />
          </g>

          {/* Firebox arch */}
          <path d="M40 156 L40 90 Q40 68 89 68 Q138 68 138 90 L138 156 Z" fill="#160c07" stroke="#2c241e" strokeWidth="3" />
          {/* Hearth slab */}
          <rect x="8" y="154" width="164" height="10" rx="3" fill="#4e463e" stroke="#221d19" strokeWidth="2" />

          {/* Glowing logs & coals */}
          <ellipse cx="89" cy="149" rx="36" ry="8" fill="url(#coalGlow)" opacity="0.9" />
          <path d="M56 149 L112 138" stroke="#3a2010" strokeWidth="7" strokeLinecap="round" />
          <path d="M64 140 L122 149" stroke="#2c160a" strokeWidth="6.5" strokeLinecap="round" />
          <path d="M68 148 L108 146" stroke="#ff6f00" strokeWidth="2" opacity="0.7" />

          {/* Flickering flames */}
          <g className="hearth-flames">
            <path d="M66 144 Q62 118 78 104 Q76 122 86 116 Q88 94 98 108 Q106 118 112 144 Z" fill="#ff5722" opacity="0.88" className="flame-outer" />
            <path d="M73 144 Q72 124 85 113 Q88 126 95 114 Q104 126 105 144 Z" fill="#ffb300" opacity="0.92" className="flame-mid" />
            <path d="M81 144 Q82 131 89 124 Q96 132 97 144 Z" fill="#fff59d" opacity="0.95" className="flame-core" />
          </g>
          {/* Gentle rising embers */}
          <circle cx="78" cy="100" r="1.8" fill="#ffd54f" className="ember e1" />
          <circle cx="96" cy="94" r="1.5" fill="#ffab40" className="ember e2" />
          <circle cx="88" cy="106" r="1.4" fill="#ffe082" className="ember e3" />

          {/* Woven cosy hearth rug */}
          <ellipse cx="186" cy="166" rx="64" ry="16" fill="#6b2420" stroke="#a66f34" strokeWidth="2.5" />
          <ellipse cx="186" cy="166" rx="52" ry="11" fill="none" stroke="#d4a74a" strokeWidth="1.2" strokeDasharray="5 4" opacity="0.75" />

          {/* ITCH — 100% original illustration of Gavin's black Staffy-type dog with tan leather collar, curled up peacefully by the fire */}
          <g transform="translate(138, 120)" data-testid="pub-itch" className="itch-dog">
            {/* Gentle tail wag */}
            <path d="M80 39 Q94 34 97 25" fill="none" stroke="#1b1c1f" strokeWidth="5.5" strokeLinecap="round" className="itch-tail" />
            {/* Curled sleek black Staffy body with breathing animation */}
            <g className="itch-breath">
              <ellipse cx="52" cy="36" rx="33" ry="18" fill="#1d1f23" stroke="#0c0d0f" strokeWidth="1.6" />
              {/* Warm firelight rim highlight on coat */}
              <path d="M23 30 Q36 18 62 21" fill="none" stroke="#ff9e40" strokeWidth="2.2" strokeLinecap="round" opacity="0.38" />
              {/* Subtle white chest blaze */}
              <ellipse cx="30" cy="39" rx="7" ry="6" fill="#e8e5df" opacity="0.88" />
              {/* Tucked front paws */}
              <ellipse cx="22" cy="46" rx="9" ry="4.5" fill="#191b1f" stroke="#0c0d0f" strokeWidth="1.2" />
              <ellipse cx="35" cy="48" rx="8.5" ry="4" fill="#1d1f23" stroke="#0c0d0f" strokeWidth="1.2" />
              {/* Tan leather collar + brass tag */}
              <path d="M20 31 Q31 38 42 30" fill="none" stroke="#c88a4b" strokeWidth="5.5" strokeLinecap="round" />
              <path d="M20 31 Q31 38 42 30" fill="none" stroke="#e5b072" strokeWidth="1.5" strokeLinecap="round" opacity="0.7" />
              <circle cx="30" cy="37" r="3" fill="#ffd54f" stroke="#8d6516" strokeWidth="0.9" />
            </g>
            {/* Friendly Staffy head resting toward the fire */}
            <g transform="translate(8, 12)">
              {/* Rose-folded Staffy ears */}
              <path d="M7 9 Q0 2 3 15 Z" fill="#16181b" stroke="#0a0b0d" strokeWidth="1.1" />
              <path d="M29 7 Q37 1 35 14 Z" fill="#16181b" stroke="#0a0b0d" strokeWidth="1.1" />
              {/* Broad friendly head */}
              <ellipse cx="19" cy="17" rx="14" ry="12" fill="#202227" stroke="#0c0d0f" strokeWidth="1.4" />
              {/* Soft muzzle */}
              <ellipse cx="13" cy="21" rx="8.5" ry="6.2" fill="#282b31" />
              {/* Glossy black nose */}
              <ellipse cx="8.5" cy="19.5" rx="3.4" ry="2.4" fill="#090a0c" />
              <ellipse cx="7.8" cy="18.8" rx="1.1" ry="0.6" fill="#6b7280" opacity="0.7" />
              {/* Warm cosy half-closed eyes enjoying the fire */}
              <path d="M13 14.5 Q15.5 13 18 14.5" fill="none" stroke="#f5d7a1" strokeWidth="1.7" strokeLinecap="round" />
              <path d="M22 14.5 Q24.5 13 27 14.5" fill="none" stroke="#f5d7a1" strokeWidth="1.7" strokeLinecap="round" />
              {/* Content little smile */}
              <path d="M11 23.5 Q14.5 25.5 18 23.5" fill="none" stroke="#6c584c" strokeWidth="1.2" strokeLinecap="round" />
            </g>
          </g>
        </svg>
      </div>
    </div>
  );
}

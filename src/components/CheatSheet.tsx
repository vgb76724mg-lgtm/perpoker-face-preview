// v1.5 Friendly Pogo-Style '?' Hand Rankings Cheat Sheet (Royal Flush -> High Card)
import { useEffect, useState } from "react";

interface RankRow {
  rank: number;
  name: string;
  desc: string;
  cards: [string, "s" | "h" | "d" | "c"][];
}

const SUIT_SYM: Record<"s" | "h" | "d" | "c", string> = { s: "♠", h: "♥", d: "♦", c: "♣" };

const HANDS: RankRow[] = [
  { rank: 1, name: "Royal Flush", desc: "A, K, Q, J, 10 all in the same suit — unbeatable!", cards: [["A", "s"], ["K", "s"], ["Q", "s"], ["J", "s"], ["10", "s"]] },
  { rank: 2, name: "Straight Flush", desc: "Five cards in a row, all the same suit.", cards: [["9", "h"], ["8", "h"], ["7", "h"], ["6", "h"], ["5", "h"]] },
  { rank: 3, name: "Four of a Kind", desc: "All four cards of the same rank (quads).", cards: [["K", "s"], ["K", "h"], ["K", "d"], ["K", "c"], ["4", "s"]] },
  { rank: 4, name: "Full House", desc: "Three of a kind plus a pair (a 'boat').", cards: [["Q", "s"], ["Q", "h"], ["Q", "d"], ["7", "c"], ["7", "s"]] },
  { rank: 5, name: "Flush", desc: "Any five cards of the same suit, any order.", cards: [["A", "d"], ["J", "d"], ["8", "d"], ["5", "d"], ["2", "d"]] },
  { rank: 6, name: "Straight", desc: "Five cards in sequence, mixed suits.", cards: [["10", "c"], ["9", "d"], ["8", "h"], ["7", "s"], ["6", "c"]] },
  { rank: 7, name: "Three of a Kind", desc: "Three cards of the same rank ('trips' or 'set').", cards: [["8", "s"], ["8", "h"], ["8", "d"], ["A", "c"], ["3", "s"]] },
  { rank: 8, name: "Two Pair", desc: "Two different pairs plus one high kicker.", cards: [["J", "s"], ["J", "h"], ["5", "d"], ["5", "c"], ["A", "s"]] },
  { rank: 9, name: "One Pair", desc: "Two cards of the same rank.", cards: [["A", "h"], ["A", "c"], ["K", "d"], ["9", "s"], ["4", "h"]] },
  { rank: 10, name: "High Card", desc: "No pair or match — highest card plays.", cards: [["A", "s"], ["Q", "d"], ["9", "c"], ["6", "h"], ["2", "s"]] },
];

export function CheatSheetModal({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="drawer-bg cheat-bg" onClick={onClose} data-testid="cheat-sheet-modal" role="dialog" aria-label="Poker Hand Rankings Cheat Sheet">
      <div className="cheat-modal" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-head">
          <h3>🃏 Hand Rankings <span className="cheat-sub">(Best → Lowest)</span></h3>
          <button className="ibtn" onClick={onClose} data-testid="btn-cheat-close" aria-label="Close cheat sheet">✕</button>
        </div>
        <div className="cheat-list">
          {HANDS.map((h) => (
            <div key={h.rank} className="cheat-row">
              <div className="cheat-num">#{h.rank}</div>
              <div className="cheat-cards" aria-hidden="true">
                {h.cards.map(([r, s], idx) => (
                  <span key={idx} className={"mini-card" + (s === "h" || s === "d" ? " red" : "")}>
                    <b>{r}</b><small>{SUIT_SYM[s]}</small>
                  </span>
                ))}
              </div>
              <div className="cheat-text">
                <div className="cheat-name">{h.name}</div>
                <div className="cheat-desc">{h.desc}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function CheatSheetButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="ibtn cheat-btn" onClick={() => setOpen(true)} title="Poker Hand Rankings Cheat Sheet" aria-label="Poker Hand Rankings Cheat Sheet" data-testid="btn-cheat-sheet">?</button>
      {open && <CheatSheetModal onClose={() => setOpen(false)} />}
    </>
  );
}

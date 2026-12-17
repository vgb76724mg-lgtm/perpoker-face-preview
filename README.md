# Perpoker Face v1 — free play-money No-Limit Texas Hold'em

**FREE PLAY-MONEY CHIPS · NO REAL MONEY.** No deposits, no cash-outs, chips have no value.

## Run
```
npm install
npm run build     # tsc + vite (dist/) + esbuild server (server-dist/)
npm start         # serves the app + WebSocket /ws/poker on $PORT (default 3456)
npm test          # engine unit tests + 50-hand bot fuzz + 2,000-hand random fuzz (chip conservation)
node verify/e2e.mjs   # live Playwright E2E vs the built server (needs /usr/bin/google-chrome)
python3 verify/montage.py
```

## Routes
- `/` and `/play`: one-tap Play Solo vs the High Rollers, Create Room (code + QR), or Join Room
- `/tv`: living-room TV table with a big QR code and room code, plus host controls. It never shows hole cards before showdown.
- `/hand?room=ABCD`: private phone hand controller (hold or tap to peek, big action buttons)

## Layout
- `server/poker/evaluator.ts`: 7-card evaluator (all 10 ranks, wheel, exact kickers, readable names)
- `server/poker/engine.ts`: server-authoritative NLHE state machine (heads-up rule, min-raise, incomplete all-in, side and split pots, per-viewer privacy)
- `server/poker/bots.ts`: High Rollers AI (Monte Carlo equity, pot odds, personality bluff and sizing)
- `server/rooms.ts`: rooms, sockets, bot pacing and banter cooldowns
- `src/audio/sfx.ts`: procedural Web Audio SFX and a lounge loop. `src/audio/voiceSlots.ts`: plug-and-play voice-lap slots
- `src/lib/qr.ts`: offline QR encoder (inline SVG, no external APIs)

All code, styling, card and chip vector graphics and sounds are original.

## v1.1 visual pass
- Caricature seat medallions: public/avatars/{oldbo,kim,prichard,karen,tinfoil}.png are head crops copied from our Perp Boy art. Trump has no caricature portrait on disk, so he gets a clean original SVG fallback.
- Subtle gold "Q" watermark on the felt, the card backs and the dealer button. Faint "PATRIOTS & HIGH ROLLERS" arc lettering.
- Small Union Jack and Stars-and-Stripes enamel pins on the table rail.
- A few cheeky banter lines and emotes.
- Super faint "123 · 321" / "589" brass text and crowned-bear silhouettes in the dark background.
- Bet chips now sit on an ellipse inside the felt, clear of the board.

## v1.2
- Trump's seat is now Macron (caricature head crop from cast_mackerel.png), with original French-satire banter.
- Chips are called Acid Chips (free play-money).
- Default starting stack is 5,000 at blinds 25/50. Host controls on /play (settings drawer) and /tv offer 1,000 / 5,000 / 10,000, which set blinds to 10/20, 25/50 or 50/100. The choice applies straight away between hands, or from the next New Game if a hand is in progress. Rebuys use the table's starting stack.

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

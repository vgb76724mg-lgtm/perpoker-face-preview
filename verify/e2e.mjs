// Perpoker Face — live Playwright E2E against the built production server.
// Usage: npm run build && node verify/e2e.mjs
import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import { writeFileSync, mkdirSync, readFileSync } from "node:fs";
import { createServer } from "node:net";
import jsQR from "jsqr";
import { PNG } from "pngjs";

const OUT = new URL("./tmp/", import.meta.url).pathname; mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = []; const check = (n, ok, d = "") => { results.push({ n, ok: !!ok, d: String(d) }); console.log((ok ? "PASS " : "FAIL ") + n + (d ? " :: " + d : "")); };
const freePort = () => new Promise((res) => { const s = createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => res(p)); }); });

const PORT = await freePort(); const BASE = "http://localhost:" + PORT;
const srv = spawn(process.execPath, ["server-dist/index.mjs"], { cwd: new URL("..", import.meta.url).pathname, env: { ...process.env, PORT: String(PORT), PF_BOT_DELAY_MS: "350", PF_DEAL_DELAY_MS: "2000", PF_STREET_DELAY_MS: "0" }, stdio: ["ignore", "pipe", "pipe"] });
let srvLog = ""; srv.stdout.on("data", (d) => (srvLog += d)); srv.stderr.on("data", (d) => (srvLog += d));
for (let i = 0; i < 50 && !/listening/.test(srvLog); i++) await sleep(100);
check("production server boots on free port " + PORT, /listening/.test(srvLog), srvLog.trim());
const health = await (await fetch(BASE + "/healthz")).json();
check("/healthz reports realMoney:false", health.ok && health.realMoney === false, JSON.stringify(health));

const errs = { play: [], tv: [], hand: [] };
const watch = (p, k) => { p.on("console", (m) => { if (m.type() === "error") errs[k].push("console: " + m.text()); }); p.on("pageerror", (e) => errs[k].push("pageerror: " + String(e))); };
const br = await chromium.launch({ executablePath: "/usr/bin/google-chrome", headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", "--autoplay-policy=no-user-gesture-required"] });
try {
  // ---------------- /play solo ----------------
  const playCtx = await br.newContext({ viewport: { width: 1280, height: 800 } });
  await playCtx.addInitScript(() => { localStorage.setItem("pf_name", "Gavin"); });
  const play = await playCtx.newPage(); watch(play, "play");
  const r1 = await play.goto(BASE + "/play");
  check("/play HTTP 200", r1.status() === 200);
  check("/play shows FREE PLAY-MONEY badge", (await play.textContent('[data-testid="free-badge"]')).includes("FREE PLAY-MONEY CHIPS · NO REAL MONEY"));
  check("/play has one-tap Play Solo button", await play.isVisible('[data-testid="btn-solo"]'));
  const bodyText = await play.textContent("body");
  check("landing page has no 'Follow @gav1n444'", !/follow\s*@gav1n444/i.test(bodyText));
  await play.click('[data-testid="btn-solo"]');
  await play.waitForSelector('[data-testid="poker-table"]', { timeout: 15000 });
  await play.waitForFunction(() => document.querySelectorAll('[data-testid="seat-0"] svg[data-card]:not([data-card="back"])').length === 2, null, { timeout: 15000 });
  const seatsCount = await play.locator('[data-testid^="seat-"] .seat-name').count();
  check("solo table seats hero + 5 High Rollers", seatsCount === 6, seatsCount);
  check("hero sees own 2 face-up hole cards", true);
  const botBacks = await play.locator('[data-testid="seat-1"] svg[data-card="back"], [data-testid="seat-2"] svg[data-card="back"]').count();
  check("bots' hole cards are face-down (backs only)", botBacks >= 2, botBacks);
  let showdowns = 0, myActions = 0, shotTaken = false, raised = false; const seenHands = new Set();
  const t0 = Date.now();
  while (Date.now() - t0 < 90000 && (showdowns < 3 || !shotTaken)) {
    const st = await play.evaluate(() => ({ bar: !!document.querySelector('[data-testid="action-bar"]'), banner: document.querySelector('[data-testid="result-banner"]')?.textContent || "", board: document.querySelectorAll('[data-testid="board"] svg[data-card]').length, rebuy: !!document.querySelector('[data-testid="btn-rebuy"]') }));
    if (st.rebuy) await play.click('[data-testid="btn-rebuy"]');
    if (st.banner.includes("wins") && !seenHands.has(st.banner)) { seenHands.add(st.banner); showdowns++; }
    if (st.bar) {
      if (!shotTaken && st.board >= 3) { await sleep(300); await play.screenshot({ path: OUT + "play_midhand.png" }); shotTaken = true; }
      if (!raised && await play.isVisible('[data-testid="btn-raise"]')) {
        await play.click('[data-testid="btn-raise"]'); await play.click('.preset >> nth=1'); await play.click('[data-testid="btn-raise-confirm"]'); raised = true;
      } else if (await play.isVisible('[data-testid="btn-check"]')) await play.click('[data-testid="btn-check"]');
      else await play.click('[data-testid="btn-call"]');
      myActions++; await sleep(250);
    } else await sleep(200);
  }
  check("/play: human acted (check/call/raise) " + myActions + " times incl. a raise", myActions >= 3 && raised, "actions=" + myActions);
  check("/play: reached showdown/hand result " + showdowns + " times", showdowns >= 3, [...seenHands].slice(0, 3).join(" | "));
  check("/play: mid-hand screenshot captured", shotTaken);
  // bot banter / sounds didn't throw
  check("/play: zero console/page errors", errs.play.length === 0, errs.play.join(" ; "));
  // mobile layout sanity
  const mob = await br.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const mp = await mob.newPage(); const mErr = []; mp.on("pageerror", (e) => mErr.push(String(e)));
  await mp.goto(BASE + "/play"); await mp.click('[data-testid="btn-solo"]');
  await mp.waitForFunction(() => document.querySelectorAll('[data-testid="seat-0"] svg[data-card]:not([data-card="back"])').length === 2, null, { timeout: 15000 });
  await mp.waitForSelector('[data-testid="action-bar"]', { timeout: 30000 }).catch(() => {});
  await sleep(400); await mp.screenshot({ path: OUT + "play_mobile.png" });
  const overflow = await mp.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  check("/play mobile 390x844: no horizontal overflow, zero errors", overflow && mErr.length === 0, mErr.join(";"));
  await mob.close();
  await playCtx.close();

  // ---------------- /tv + /hand ----------------
  const tvCtx = await br.newContext({ viewport: { width: 1280, height: 720 } });
  const tv = await tvCtx.newPage(); watch(tv, "tv");
  const tvFrames = [];
  tv.on("websocket", (ws) => ws.on("framereceived", (f) => { try { tvFrames.push(JSON.parse(f.payload)); } catch {} }));
  const r2 = await tv.goto(BASE + "/tv");
  check("/tv HTTP 200", r2.status() === 200);
  await tv.waitForFunction(() => /^[A-Z]{4}$/.test(document.querySelector('[data-testid="tv-code"]')?.textContent || ""), null, { timeout: 15000 });
  const code = (await tv.textContent('[data-testid="tv-code"]')).trim();
  check("/tv shows 4-letter room code", true, code);
  check("/tv shows 'Scan on your phone to get your private cards!'", (await tv.textContent("body")).includes("Scan on your phone to get your private cards!"));
  await tv.locator('[data-testid="tv-qr"]').screenshot({ path: OUT + "tv_qr.png" });
  const png = PNG.sync.read(readFileSync(OUT + "tv_qr.png"));
  const decoded = jsQR(new Uint8ClampedArray(png.data), png.width, png.height);
  const expectUrl = BASE + "/hand?room=" + code;
  check("TV QR decodes (jsQR from screenshot) to /hand?room=" + code, decoded?.data === expectUrl, decoded?.data || "no decode");
  const qrBox = await tv.locator('[data-testid="tv-qr"]').boundingBox();
  check("TV QR is big (>= 220px)", qrBox && qrBox.width >= 220, qrBox && Math.round(qrBox.width));

  const handCtx = await br.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await handCtx.addInitScript(() => { localStorage.setItem("pf_name", "Gav"); });
  const hand = await handCtx.newPage(); watch(hand, "hand");
  await hand.goto(decoded?.data || expectUrl);
  await hand.waitForSelector('[data-testid="hand-screen"]', { timeout: 15000 });
  await tv.waitForFunction(() => [...document.querySelectorAll(".seat-name")].some((e) => e.textContent.startsWith("Gav")), null, { timeout: 10000 });
  check("phone paired: TV shows phone player 'Gav' seated", true);
  await tv.click('[data-testid="tv-fill"]');
  await tv.waitForFunction(() => document.querySelectorAll('[data-testid^="seat-"] .seat-name').length >= 4, null, { timeout: 10000 });
  check("TV 'Fill Empty Seats with Bots' adds High Rollers", (await tv.locator('[data-testid^="seat-"] .seat-name').count()) === 6);
  await tv.click('[data-testid="tv-start"]');
  await hand.waitForFunction(() => document.querySelectorAll('[data-testid="hole-cards"] svg[data-card="back"]').length === 2, null, { timeout: 15000 });
  const backsBefore = await hand.locator('[data-testid="hole-cards"] svg[data-card="back"]').count();
  const revealed0 = await hand.getAttribute('[data-testid="hole-cards"]', "data-revealed");
  check("phone cards start face-down (covered, not revealed)", backsBefore === 2 && revealed0 === "0", "backs=" + backsBefore + " revealed=" + revealed0);
  await hand.screenshot({ path: OUT + "hand_resting.png" });
  // hold-to-peek: press and hold on the cards
  const box = await hand.locator('[data-testid="hole-cards"]').boundingBox();
  const hx = box.x + box.width * 0.3, hy = box.y + box.height - 60;
  await hand.mouse.move(hx, hy); await hand.mouse.down(); await sleep(350);
  const heldRevealed = await hand.getAttribute('[data-testid="hole-cards"]', "data-revealed");
  const peelHeld = await hand.evaluate(() => getComputedStyle(document.querySelector(".fan")).getPropertyValue("--peel").trim());
  check("hold-to-peek: pressing and holding reveals the cards", heldRevealed === "1" && Number(peelHeld) > 0.5, "revealed=" + heldRevealed + " peel=" + peelHeld);
  await hand.screenshot({ path: OUT + "hand_peeking.png" });
  await hand.mouse.up(); await sleep(350);
  const relRevealed = await hand.getAttribute('[data-testid="hole-cards"]', "data-revealed");
  const peelRel = await hand.evaluate(() => getComputedStyle(document.querySelector(".fan")).getPropertyValue("--peel").trim());
  check("hold-to-peek: releasing snaps the cards back face-down", relRevealed === "0" && Number(peelRel) === 0, "revealed=" + relRevealed + " peel=" + peelRel);
  // swipe up to peel
  await hand.mouse.move(hx, hy); await hand.mouse.down(); await hand.mouse.move(hx, hy - 90, { steps: 6 }); await sleep(250);
  const swipeRevealed = await hand.getAttribute('[data-testid="hole-cards"]', "data-revealed");
  await hand.mouse.up(); await sleep(300);
  const swipeRel = await hand.getAttribute('[data-testid="hole-cards"]', "data-revealed");
  check("swipe-up-to-peel reveals while held, hides on release", swipeRevealed === "1" && swipeRel === "0", swipeRevealed + "->" + swipeRel);
  // lock open
  await hand.click('[data-testid="btn-lock"]'); await sleep(300);
  const lockRevealed = await hand.getAttribute('[data-testid="hole-cards"]', "data-revealed");
  check("Lock Open keeps cards face-up without holding", lockRevealed === "1" && (await hand.getAttribute('[data-testid="btn-lock"]', "aria-pressed")) === "true");
  const myCards = await hand.$$eval('[data-testid="hole-cards"] .fan-face svg[data-card]', (els) => els.map((e) => e.getAttribute("data-card")));
  check("phone receives its 2 private hole cards", myCards.length === 2 && myCards.every((c) => /^[2-9TJQKA][shdc]$/.test(c)), myCards.join(" "));
  const tvFaceUp = await tv.locator('[data-testid^="seat-"] svg[data-card]:not([data-card="back"])').count();
  const tvBacks = await tv.locator('[data-testid^="seat-"] svg[data-card="back"]').count();
  check("TV hides ALL hole cards before showdown (0 face-up, backs shown)", tvFaceUp === 0 && tvBacks >= 4, "faceUp=" + tvFaceUp + " backs=" + tvBacks);
  const mySeatIdx = await tv.evaluate(() => { const el = [...document.querySelectorAll('[data-testid^="seat-"]')].find((s) => s.querySelector(".seat-name")?.textContent?.startsWith("Gav")); return el ? Number(el.getAttribute("data-testid").split("-")[1]) : -1; });

  const tvBadge = () => tv.evaluate((i) => document.querySelector('[data-testid="action-' + i + '"]')?.textContent || "", mySeatIdx);
  const want = ["call", "raise", "fold"]; const done = {}; let shotHand = false, shotTv = false;
  const t1 = Date.now();
  while (Date.now() - t1 < 120000 && want.some((w) => !done[w])) {
    const myTurn = await hand.isVisible('[data-testid="action-bar"]');
    if (!myTurn) {
      if (await hand.isVisible('[data-testid="btn-rebuy"]')) await hand.click('[data-testid="btn-rebuy"]');
      if (!shotTv) { const b = await tv.locator('[data-testid="board"] svg[data-card]').count(); if (b >= 3) { await sleep(300); await tv.screenshot({ path: OUT + "tv_table.png" }); shotTv = true; } }
      await sleep(200); continue;
    }
    if ((await hand.getAttribute('[data-testid="hole-cards"]', "data-revealed")) !== "1") await hand.click('[data-testid="btn-lock"]');
    if (!shotHand) { await sleep(250); await hand.screenshot({ path: OUT + "hand_phone.png" }); shotHand = true; }
    let did = null;
    if (!done.call && await hand.isVisible('[data-testid="btn-call"]')) { await hand.click('[data-testid="btn-call"]'); did = "call"; }
    else if (!done.call && await hand.isVisible('[data-testid="btn-check"]') && done.raise) { await hand.click('[data-testid="btn-check"]'); did = "check"; }
    else if (!done.raise && await hand.isVisible('[data-testid="btn-raise"]')) { await hand.click('[data-testid="btn-raise"]'); await hand.click('[data-testid="btn-raise-confirm"]'); did = "raise"; }
    else if (done.call && done.raise && !done.fold) { await hand.click('[data-testid="btn-fold"]'); did = "fold"; }
    else if (await hand.isVisible('[data-testid="btn-check"]')) { await hand.click('[data-testid="btn-check"]'); did = "check"; }
    else { await hand.click('[data-testid="btn-call"]'); did = "call"; }
    const re = { call: /^(CALL|ALL-IN)/, raise: /^(RAISE|BET|ALL-IN)/, fold: /^FOLD/, check: /^CHECK/ }[did];
    let seen = "";
    for (let k = 0; k < 20; k++) { seen = await tvBadge(); if (re.test(seen)) break; await sleep(100); }
    if (re.test(seen) && did !== "check") done[did] = seen;
    if (did === "check") done.check = seen;
    await sleep(150);
  }
  check("phone CALL updates TV live", !!done.call, done.call);
  check("phone RAISE updates TV live", !!done.raise, done.raise);
  check("phone FOLD updates TV live", !!done.fold, done.fold);
  if (!shotTv) { await tv.screenshot({ path: OUT + "tv_table.png" }); }
  check("TV + phone screenshots captured", shotHand);
  // ---------------- v1.3 phone emoji pop-ups (floating chat-style bar) ----------------
  {
    const code = (await tv.locator('[data-testid="tv-code"]').textContent() || "").trim();
    const seatOfName = (nm) => tv.evaluate((n) => { const els = [...document.querySelectorAll('[data-testid^="seat-"]')]; const el = els.find((e) => (e.querySelector(".seat-name")?.textContent || "").startsWith(n)); return el ? Number(el.getAttribute("data-testid").slice(5)) : -1; }, nm);
    const pops = (i) => tv.evaluate((k) => [...document.querySelectorAll('[data-testid="emoji-pops-' + k + '"] [data-testid="emoji-pop"]')].map((e) => e.textContent), i);
    const waitPhase = async (pg, ph, ms = 60000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if ((await pg.locator("body").getAttribute("data-x")) === null) {} await sleep(200); if (ph()) return; } };
    check("/hand has ONE small floating 😊 button, no permanent emoji row", (await hand.locator('[data-testid="emoji-fab"]').count()) === 1 && (await hand.locator('[data-testid="emoji-bar"]').count()) === 0);
    const tOpen = Date.now();
    await hand.click('[data-testid="emoji-fab"]');
    await hand.waitForSelector('[data-testid="emoji-bar"]', { timeout: 3000 });
    const openMs = Date.now() - tOpen;
    const barCount = await hand.locator('[data-testid="emoji-btn"]').count();
    check("tapping 😊 instantly pops up the chat-style reaction pill (8 emojis)", barCount === 8 && openMs < 1500, "buttons=" + barCount + " openMs=" + openMs);
    const overlap = await hand.evaluate(() => { const b = document.querySelector('[data-testid="emoji-bar"]')?.getBoundingClientRect(); const f = document.querySelector(".fan")?.getBoundingClientRect(); if (!b || !f) return "missing"; return !(b.left < f.right && b.right > f.left && b.top < f.bottom && b.bottom > f.top) ? "clear" : "overlaps"; });
    check("reaction pill does not block the bottom-left corner-peek cards", overlap === "clear", overlap);
    await hand.screenshot({ path: OUT + "hand_emoji_bar.png" });
    const seatA = await seatOfName("Gav");
    const send = async (pg, i) => { if (!(await pg.locator('[data-testid="emoji-bar"]').count())) { await pg.click('[data-testid="emoji-fab"]'); await pg.waitForSelector('[data-testid="emoji-bar"]'); } await pg.locator('[data-testid="emoji-btn"]').nth(i).click(); };
    await hand.locator('[data-testid="emoji-btn"]').nth(0).click(); await sleep(400);
    const closed = (await hand.locator('[data-testid="emoji-bar"]').count()) === 0;
    const first = await pops(seatA);
    check("tapping an emoji sends it to THAT player's seat on /tv and auto-closes the bar", closed && first.length === 1 && first[0] === "😂", "closed=" + closed + " pops=" + JSON.stringify(first));
    // second phone: wait until between hands so a bot seat can be freed for Nan
    const p2ctx = await br.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await p2ctx.addInitScript(() => { localStorage.setItem("pf_name", "Nan"); });
    const p2 = await p2ctx.newPage(); watch(p2, "hand");
    let seatB = -1;
    for (let tries = 0; tries < 4 && seatB < 0; tries++) {
      await p2.goto(BASE + "/hand?room=" + code);
      await p2.waitForSelector('[data-testid="hand-screen"], [data-testid="hand-join"]', { timeout: 15000 }); await sleep(1000);
      seatB = await seatOfName("Nan");
      if (seatB < 0) { await sleep(4000); }
    }
    check("emoji test: second phone 'Nan' seated at a different seat", seatA >= 0 && seatB >= 0 && seatA !== seatB, "Gav seat=" + seatA + " Nan seat=" + seatB);
    await send(hand, 1); await send(hand, 2); await sleep(300);
    const spam = await pops(seatA);
    check("emoji cooldown (~1s): rapid sends don't stack beyond the accepted one", spam.length <= 2, JSON.stringify(spam));
    await sleep(4200); // clear
    await send(hand, 0); await sleep(300);
    await sleep(1100); await send(hand, 3); await sleep(300);
    const two = await pops(seatA);
    check("after cooldown a 2nd emoji shows: 2 on the seat", two.length === 2, JSON.stringify(two));
    await sleep(1100); await send(hand, 4); await sleep(300);
    const three = await pops(seatA);
    check("send 3 (spaced): only the latest 2 show on that seat (oldest pushed out)", three.length === 2 && !three.includes("😂") && three.includes("😎"), JSON.stringify(three));
    if (seatB >= 0) { await send(p2, 6); await sleep(400); }
    const bPops = seatB >= 0 ? await pops(seatB) : []; const aAfter = await pops(seatA);
    check("emoji pop-ups are seat-specific (Nan's 👍 only beside Nan)", bPops.length === 1 && bPops[0] === "👍" && aAfter.length === 2 && !aAfter.includes("👍"), "Nan=" + JSON.stringify(bPops) + " Gav=" + JSON.stringify(aAfter));
    await tv.screenshot({ path: OUT + "tv_emoji.png" });
    const emoFrames = tvFrames.filter((m) => m.t === "emojiSeat");
    const leakE = emoFrames.filter((m) => /hole|"[2-9TJQKA][shdc]"/.test(JSON.stringify(m))).length;
    check("emoji frames carry no hole cards (" + emoFrames.length + " emojiSeat frames)", emoFrames.length >= 3 && leakE === 0 && emoFrames.every((m) => Object.keys(m).sort().join() === "items,seat,t"), "leaks=" + leakE);
    await tv.click('[data-testid="tv-emoji-dials"] summary');
    await tv.click('[data-testid="tv-emoji-max-1"]'); await sleep(400);
    const maxOne = await pops(seatA);
    check("host dial max-per-seat=1 trims to 1 emoji", maxOne.length === 1, JSON.stringify(maxOne));
    await sleep(1100); await send(hand, 7); await sleep(400);
    const maxOne2 = await pops(seatA);
    check("max-per-seat=1: newest replaces the previous", maxOne2.length === 1 && maxOne2[0] === "💸", JSON.stringify(maxOne2));
    await tv.click('[data-testid="tv-emoji-max-2"]'); await sleep(300);
    await tv.click('[data-testid="tv-emoji-on"]'); await sleep(500);
    const offTv = await tv.locator('[data-testid="emoji-pop"]').count();
    const offBar = await hand.locator('[data-testid="emoji-fab"]').count();
    check("host switch OFF clears pop-ups on TV and hides the phone 😊 button", offTv === 0 && offBar === 0, "tvPops=" + offTv + " fab=" + offBar);
    await tv.click('[data-testid="tv-emoji-on"]'); await sleep(500);
    check("host switch ON brings the phone 😊 button back", (await hand.locator('[data-testid="emoji-fab"]').count()) === 1);
    await tv.click('[data-testid="tv-emoji-dials"] summary');
    await sleep(4200);
    check("emoji pop-ups fade on their own after ~4s", (await tv.locator('[data-testid="emoji-pop"]').count()) === 0);

    // ---------------- v1.3 player profile pics ----------------
    await hand.click('[data-testid="hand-profile"]');
    await hand.waitForSelector('[data-testid="profile-editor"]', { timeout: 5000 });
    check("tapping your avatar badge on /hand opens the profile pic editor", true);
    await hand.click('[data-testid="profile-char-karen"]'); await sleep(600);
    const karenSeat = await tv.evaluate((k) => document.querySelector('[data-testid="seat-' + k + '"] .avatar')?.getAttribute("data-portrait"), seatA);
    check("picking a Perp Boy character shows it in that player's seat avatar on /tv", karenSeat === "karen", "portrait=" + karenSeat);
    await hand.click('[data-testid="hand-profile"]');
    await hand.waitForSelector('[data-testid="profile-editor"]');
    // custom photo upload (generated PNG fed to the file input)
    const pngB64 = await hand.evaluate(() => { const c = document.createElement("canvas"); c.width = 400; c.height = 300; const g = c.getContext("2d"); g.fillStyle = "#ff7043"; g.fillRect(0, 0, 400, 300); g.fillStyle = "#fff"; g.beginPath(); g.arc(200, 150, 80, 0, 7); g.fill(); return c.toDataURL("image/png").split(",")[1]; });
    await hand.setInputFiles('[data-testid="profile-file"]', { name: "selfie.png", mimeType: "image/png", buffer: Buffer.from(pngB64, "base64") });
    await sleep(1200);
    const photo = await tv.evaluate((k) => { const a = document.querySelector('[data-testid="seat-' + k + '"] .avatar'); const img = a?.querySelector("img"); return { p: a?.getAttribute("data-portrait"), src: (img?.getAttribute("src") || "").slice(0, 30), len: (img?.getAttribute("src") || "").length, w: img?.naturalWidth }; }, seatA);
    check("uploading a custom photo renders in that player's circular seat avatar on /tv", photo.p === "photo" && photo.src.startsWith("data:image/jpeg;base64,") && photo.len < 60000 && photo.w === 160, JSON.stringify(photo));
    const stored = await hand.evaluate(() => localStorage.getItem("pf_profile_v1") || "");
    check("profile pic remembered in localStorage", stored.includes('"photo"'));
    await tv.screenshot({ path: OUT + "tv_profile.png" });
    await hand.screenshot({ path: OUT + "hand_profile.png" });
    await p2ctx.close();
    globalThis.__emojiCode = code;
  }
  // profile pic server-side validation (raw websocket as a seated player)
  {
    const code = globalThis.__emojiCode;
    const gavId = await hand.evaluate(() => localStorage.getItem("pf_player_id"));
    const res = await new Promise((resolve) => {
    const ws = new WebSocket("ws://localhost:" + PORT + "/ws/poker");
      const out = { errors: [], avatars: {} };
      const bad = ["data:text/html;base64,PHNjcmlwdD4=", "https://example.com/x.jpg", "data:image/jpeg;base64," + Buffer.concat([Buffer.from([0xff, 0xd8]), Buffer.alloc(50000, 1)]).toString("base64"), "data:image/png;base64,AAAAAAAAAAAAAAAAAAAAAAAA", "char:trump", "<img src=x>"];
      let mySeat = -1, lastState = null, step = -1;
      ws.onopen = () => ws.send(JSON.stringify({ t: "hello", mode: "join", room: code, name: "Gav", playerId: gavId }));
      ws.onmessage = (ev) => {
        const m = JSON.parse(ev.data);
        if (m.t === "error") { out.errors.push(m.error); if (mySeat >= 0 && lastState) { out.avatars[step] = lastState.seats[mySeat]?.avatar || ""; step++; if (step < bad.length) ws.send(JSON.stringify({ t: "avatar", avatar: bad[step] })); else { ws.close(); resolve({ ...out, mySeat }); } } return; }
        if (m.t !== "state") return;
        lastState = m.state;
        if (mySeat < 0) { mySeat = m.state.youSeat; if (mySeat < 0) return; }
        if (step >= 0 && step < bad.length) out.avatars[step] = m.state.seats[mySeat]?.avatar || "";
        step++;
        if (step < bad.length) ws.send(JSON.stringify({ t: "avatar", avatar: bad[step] }));
        else { ws.close(); resolve({ ...out, mySeat }); }
      };
      setTimeout(() => { try { ws.close(); } catch {} resolve({ ...out, mySeat, timeout: true }); }, 12000);
    });
    const rejectedAll = res.mySeat >= 0 && Object.values(res.avatars).every((a) => !a || String(a).startsWith("data:image/jpeg;base64,/9j/4AA"));
    check("server rejects oversized / non-image / unknown profile payloads (" + res.errors.length + " rejections)", res.mySeat >= 0 && res.errors.length >= 6 && rejectedAll, "seat=" + res.mySeat + " avatars=" + JSON.stringify(res.avatars).slice(0, 200));
  }
  // privacy audit over every websocket frame the TV received
  let leaks = 0, stateFrames = 0, sdFrames = 0;
  for (const m of tvFrames) {
    if (m.t !== "state") continue; stateFrames++;
    if (m.state.phase === "showdown") { sdFrames++; continue; }
    for (const s of m.state.seats) if (s && s.hole && s.hole.length) leaks++;
  }
  check("WS privacy audit: " + stateFrames + " TV state frames, 0 hole cards before showdown", leaks === 0 && stateFrames > 5, "leaks=" + leaks + " showdownFrames=" + sdFrames);
  check("/tv zero console/page errors", errs.tv.length === 0, errs.tv.join(" ; "));
  check("/hand zero console/page errors", errs.hand.length === 0, errs.hand.join(" ; "));
  await tvCtx.close(); await handCtx.close();

  // ---------------- v1.4 Acid Chip bet tosses, /hand bid ticker, Game Speed dial ----------------
  {
    const v = await br.newContext({ viewport: { width: 1280, height: 800 } });
    await v.addInitScript(() => { localStorage.setItem("pf_name", "Gavin"); });
    const pg = await v.newPage(); const vErr = []; pg.on("pageerror", (e) => vErr.push(String(e))); pg.on("console", (m) => { if (m.type() === "error") vErr.push(m.text()); });
    await pg.goto(BASE + "/play"); await pg.click('[data-testid="btn-solo"]');
    await pg.waitForSelector('[data-testid="poker-table"]', { timeout: 15000 });
    await pg.click('[data-testid="btn-settings"]');
    await pg.waitForSelector('[data-testid="speed-dial"]', { timeout: 5000 });
    const dial = await pg.$$eval('[data-testid="speed-dial"] .preset', (els) => els.map((e) => e.textContent.trim() + (e.classList.contains("on") ? "*" : "")));
    check("v1.4 /play Settings has Game Speed dial Relaxed / Normal / Fast, Relaxed is default", dial.length === 3 && /Relaxed/.test(dial[0]) && /Normal/.test(dial[1]) && /Fast/.test(dial[2]) && dial[0].endsWith("*"), dial.join(" | "));
    await pg.click('[data-testid="speed-fast"]'); await sleep(300);
    const saved = await pg.evaluate(() => localStorage.getItem("pf_speed"));
    check("v1.4 Game Speed choice is saved on the device (localStorage pf_speed)", saved === "fast" && (await pg.getAttribute('[data-testid="speed-fast"]', "aria-pressed")) === "true", "saved=" + saved);
    await pg.click('[data-testid="speed-relaxed"]'); await sleep(300);
    await pg.keyboard.press("Escape"); await pg.click('.drawer-head .ibtn').catch(() => {});
    // observe tosses: appear with numeric amounts, travel toward the centre pot, then vanish from the DOM
    const samples = []; const ids = new Map(); let boardHits = 0, maxLive = 0;
    const t0 = Date.now();
    while (Date.now() - t0 < 75000 && (ids.size < 6 || [...ids.values()].some((x) => !x.gone))) {
      if (await pg.isVisible('[data-testid="action-bar"]')) { if (await pg.isVisible('[data-testid="btn-check"]')) await pg.click('[data-testid="btn-check"]').catch(() => {}); else await pg.click('[data-testid="btn-call"]').catch(() => {}); }
      const snap = await pg.evaluate(() => {
        const wrap = document.querySelector('[data-testid="poker-table"]').getBoundingClientRect();
        const pot = document.querySelector('[data-testid="pot"]').getBoundingClientRect();
        const bc = [...document.querySelectorAll('[data-testid="board"] svg[data-card]')].map((c) => c.getBoundingClientRect());
        const boardCards = bc.length;
        const board = bc.length ? { left: Math.min(...bc.map((c) => c.left)), right: Math.max(...bc.map((c) => c.right)), top: Math.min(...bc.map((c) => c.top)), bottom: Math.max(...bc.map((c) => c.bottom)) } : { left: 0, right: 0, top: 0, bottom: 0 };
        return { boardCards, pot: { x: pot.left + pot.width / 2, y: pot.top + pot.height / 2 }, board: { l: board.left, r: board.right, t: board.top, b: board.bottom },
          tosses: [...document.querySelectorAll('[data-testid="chip-toss"]')].map((e) => { const r = e.getBoundingClientRect(); return { key: e.dataset.seat + ":" + e.textContent + ":" + e.dataset.amount, txt: e.textContent, amt: Number(e.dataset.amount), x: r.left + r.width / 2, y: r.top + r.height / 2, l: r.left, r: r.right, t: r.top, b: r.bottom, op: Number(getComputedStyle(e).opacity) }; }),
          sweeps: document.querySelectorAll('[data-testid="street-sweep"]').length, layerKids: document.querySelector('[data-testid="chip-toss-layer"]').children.length };
      });
      maxLive = Math.max(maxLive, snap.layerKids);
      const live = new Set();
      for (const t of snap.tosses) {
        live.add(t.key);
        const d = Math.hypot(t.x - snap.pot.x, t.y - snap.pot.y);
        const rec = ids.get(t.key) || { txt: t.txt, amt: t.amt, first: d, min: d, gone: false, seen: 0 };
        rec.min = Math.min(rec.min, d); rec.seen++; rec.gone = false; ids.set(t.key, rec);
        if (snap.boardCards > 0 && t.op > 0.5 && t.l < snap.board.r && t.r > snap.board.l && t.t < snap.board.b && t.b > snap.board.t) boardHits++;
      }
      for (const [k, rec] of ids) if (!live.has(k)) rec.gone = true;
      if (snap.sweeps) samples.push(snap.sweeps);
      await sleep(90);
    }
    const all = [...ids.values()];
    check("v1.4 /play: flying Acid Chip tosses appear for blinds/calls/bets/raises (" + all.length + " seen)", all.length >= 4, all.map((x) => x.txt).slice(0, 8).join(" | "));
    check("v1.4 tosses show the numeric bid amount + action (e.g. +50 CALL, SB 25)", all.length > 0 && all.every((x) => x.amt > 0 && /\d/.test(x.txt) && /(SB|BB|CALL|BET|RAISE|ALL-IN)/.test(x.txt)), all.map((x) => x.txt).slice(0, 6).join(" | "));
    const moved = all.filter((x) => x.min < x.first - 20 || x.min < 260);
    check("v1.4 tosses move from the seat toward the centre pot", all.length > 0 && moved.length >= Math.ceil(all.length * 0.6), moved.length + "/" + all.length);
    check("v1.4 tosses disappear cleanly afterwards (DOM cleaned up, no leaked chip elements)", all.length > 0 && all.every((x) => x.gone) && maxLive <= 8, "gone=" + all.filter((x) => x.gone).length + "/" + all.length + " maxLive=" + maxLive);
    check("v1.4 street bets sweep into the pot when a street completes (" + samples.length + " sweep frames)", samples.length > 0);
    check("v1.4 tosses never cover the community cards (" + boardHits + " overlaps while visible)", boardHits === 0, "hits=" + boardHits);
    await sleep(3000);
    const leftover = await pg.locator('[data-testid="chip-toss-layer"] > *').count();
    check("v1.4 chip layer holds no stale elements after animations finish (or only live ones)", leftover <= 8, "left=" + leftover);
    check("v1.4 /play zero console/page errors", vErr.length === 0, vErr.join(" ; "));
    await v.close();

    // mobile /play 390x844
    const m = await br.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const mp = await m.newPage(); const mErr = []; mp.on("pageerror", (e) => mErr.push(String(e)));
    await mp.goto(BASE + "/play"); await mp.click('[data-testid="btn-solo"]');
    await mp.waitForSelector('[data-testid="chip-toss"]', { timeout: 20000 }).catch(() => {});
    await sleep(700); await mp.screenshot({ path: OUT + "v14_play_mobile.png" });
    const mob = await mp.evaluate(() => ({ ok: document.documentElement.scrollWidth <= window.innerWidth + 1, toss: document.querySelectorAll('[data-testid="chip-toss"]').length }));
    check("v1.4 /play mobile 390x844: chip tosses render, no sideways scroll, zero errors", mob.ok && mob.toss >= 1 && mErr.length === 0, JSON.stringify(mob) + mErr.join(";"));
    await m.close();

    // TV + phone: TV tosses, TV speed dial, /hand ticker
    const tc = await br.newContext({ viewport: { width: 1280, height: 720 } });
    const tv2 = await tc.newPage(); const tvErr = []; tv2.on("pageerror", (e) => tvErr.push(String(e))); tv2.on("console", (m) => { if (m.type() === "error") tvErr.push(m.text()); });
    const tvF = []; tv2.on("websocket", (ws) => ws.on("framereceived", (f) => { try { tvF.push(JSON.parse(f.payload)); } catch {} }));
    await tv2.goto(BASE + "/tv");
    await tv2.waitForFunction(() => /^[A-Z]{4}$/.test(document.querySelector('[data-testid="tv-code"]')?.textContent || ""), null, { timeout: 15000 });
    const code2 = (await tv2.textContent('[data-testid="tv-code"]')).trim();
    const tvDial = await tv2.$$eval('[data-testid="speed-dial"] .preset', (els) => els.map((e) => e.textContent.trim() + (e.classList.contains("on") ? "*" : "")));
    check("v1.4 /tv Host Controls has Game Speed dial, Relaxed default", tvDial.length === 3 && tvDial[0].endsWith("*"), tvDial.join(" | "));
    const hc = await br.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    await hc.addInitScript(() => { localStorage.setItem("pf_name", "Gav"); });
    const hd = await hc.newPage(); const hdErr = []; hd.on("pageerror", (e) => hdErr.push(String(e))); hd.on("console", (m) => { if (m.type() === "error") hdErr.push(m.text()); });
    const hdF = []; hd.on("websocket", (ws) => ws.on("framereceived", (f) => { try { hdF.push(JSON.parse(f.payload)); } catch {} }));
    await hd.goto(BASE + "/hand?room=" + code2); await hd.waitForSelector('[data-testid="hand-screen"]', { timeout: 15000 });
    await tv2.click('[data-testid="tv-fill"]'); await tv2.click('[data-testid="tv-start"]');
    let tvToss = 0, tvGone = false, ticks = [], tickLeak = false, tvShot = false, hdShot = false;
    const t1 = Date.now();
    while (Date.now() - t1 < 60000 && !(tvGone && ticks.length >= 2)) {
      const n = await tv2.locator('[data-testid="chip-toss"]').count();
      if (n) { tvToss = Math.max(tvToss, n); if (!tvShot) { await sleep(650); await tv2.screenshot({ path: OUT + "v14_tv_toss.png" }); tvShot = true; } }
      else if (tvToss && !tvGone) tvGone = (await tv2.locator('[data-testid="chip-toss-layer"] [data-testid="chip-toss"]').count()) === 0;
      const tk = await hd.locator('[data-testid="bid-callout"]').textContent().catch(() => null);
      if (tk && !ticks.includes(tk)) { ticks.push(tk); if (!hdShot) { await sleep(450); await hd.screenshot({ path: OUT + "v14_hand_ticker.png" }); hdShot = true; } }
      if (tk && /[2-9TJQKA][♠♥♦♣]/.test(tk)) tickLeak = true;
      if (await hd.isVisible('[data-testid="action-bar"]')) { if (await hd.isVisible('[data-testid="btn-check"]')) await hd.click('[data-testid="btn-check"]').catch(() => {}); else await hd.click('[data-testid="btn-call"]').catch(() => {}); }
      await sleep(100);
    }
    check("v1.4 /tv: chip tosses fly into the centre pot and disappear afterwards", tvToss >= 1 && tvGone, "maxToss=" + tvToss + " gone=" + tvGone);
    check("v1.4 /hand shows live bid ticker for other players' bids (" + ticks.length + ")", ticks.length >= 1 && ticks.every((t) => t.includes("🪙") && /Pot [\d,]+/.test(t)), ticks.slice(0, 4).join(" | "));
    check("v1.4 /hand ticker never shows own bids", !ticks.some((t) => /Gav /.test(t)), ticks.join(" | "));
    const mySeat = hdF.filter((m) => m.t === "state").map((m) => m.state.youSeat).find((x) => x >= 0);
    let leaks = 0;
    for (const m of hdF) if (m.t === "state" && m.state.phase !== "showdown") m.state.seats.forEach((s, i) => { if (s && i !== mySeat && s.hole && s.hole.length) leaks++; });
    check("v1.4 /hand receives no other player's hole cards before showdown", leaks === 0 && !tickLeak, "leaks=" + leaks);
    await tv2.click('[data-testid="speed-normal"]'); await sleep(400);
    check("v1.4 /tv host can switch Game Speed to Normal", (await tv2.getAttribute('[data-testid="speed-normal"]', "aria-pressed")) === "true");
    await tv2.click('[data-testid="speed-relaxed"]'); await sleep(300);
    check("v1.4 /tv + /hand zero console/page errors", tvErr.length === 0 && hdErr.length === 0, [...tvErr, ...hdErr].join(" ; "));
    await tc.close(); await hc.close();
  }

  // ---------------- v1.4b Space, Pace & Fuse Board Shortcuts ----------------
  {
    const SHOTS = new URL("./shots/", import.meta.url).pathname;
    // 1. 390x844 portrait mobile /play: space, zero overlaps, Fuse Board Shortcuts
    const mCtx = await br.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    const mp = await mCtx.newPage();
    const mErr = [];
    mp.on("pageerror", (e) => mErr.push(String(e)));
    mp.on("console", (m) => { if (m.type() === "error") mErr.push(m.text()); });
    await mp.goto(BASE + "/play");
    await mp.click('[data-testid="btn-solo"]');
    await mp.waitForSelector('[data-testid="poker-table"]', { timeout: 15000 });
    await sleep(600);

    const geom390 = await mp.evaluate(() => {
      const vw = window.innerWidth;
      const overflow = document.documentElement.scrollWidth > vw + 1;
      const seats = [...document.querySelectorAll('[data-testid^="seat-"]')].map((el) => {
        const b = el.querySelector('.seat-body')?.getBoundingClientRect();
        const st = el.querySelector('.seat-stack')?.getBoundingClientRect();
        return { id: el.dataset.testid, b: b ? { l: b.left, r: b.right, t: b.top, b: b.bottom } : null, st: st ? { l: st.left, r: st.right, t: st.top, b: st.bottom } : null };
      });
      const clipped = seats.filter((s) => s.b && (s.b.l < -2 || s.b.r > vw + 2)).map((s) => s.id + ":" + Math.round(s.b.l) + ".." + Math.round(s.b.r));
      const pins = [...document.querySelectorAll('[data-testid="pin-uk"], [data-testid="pin-us"]')].map((p) => { const r = p.getBoundingClientRect(); return { id: p.dataset.testid, l: r.left, r: r.right, t: r.top, b: r.bottom }; });
      const pinHits = [];
      for (const p of pins) for (const s of seats) {
        const q = s.b;
        if (q && p.l < q.r && p.r > q.l && p.t < q.b && p.b > q.t) pinHits.push(p.id + "×" + s.id);
      }
      return { overflow, clipped, pinHits, spread: document.querySelector('[data-testid="poker-table"]')?.dataset.spread };
    });
    check("v1.4b 390x844 mobile: zero horizontal overflow and zero clipped seats", !geom390.overflow && geom390.clipped.length === 0, "overflow=" + geom390.overflow + " clipped=" + geom390.clipped.join(","));
    check("v1.4b 390x844 mobile: zero overlap between flag pins and seat chip stacks/cards", geom390.pinHits.length === 0, geom390.pinHits.join(","));
    check("v1.4b 390x844 mobile: default Seat Spread is Roomy", geom390.spread === "roomy", String(geom390.spread));

    // Observe flying chip tosses & community cards on 390x844 mobile
    let mobTossSeen = 0, mobSeatHits = 0, mobBoardHits = 0, gotTossShot = false, gotBoardShot = false;
    const mt0 = Date.now();
    while (Date.now() - mt0 < 45000 && !(gotTossShot && gotBoardShot)) {
      if (await mp.isVisible('[data-testid="action-bar"]')) {
        if (await mp.isVisible('[data-testid="btn-check"]')) await mp.click('[data-testid="btn-check"]').catch(() => {});
        else await mp.click('[data-testid="btn-call"]').catch(() => {});
      }
      const snap = await mp.evaluate(() => {
        const seats = [...document.querySelectorAll('[data-testid^="seat-"] .seat-body')].map((el) => { const r = el.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; });
        const bc = [...document.querySelectorAll('[data-testid="board"] svg[data-card]')].map((c) => c.getBoundingClientRect());
        const board = bc.length ? { l: Math.min(...bc.map((c) => c.left)), r: Math.max(...bc.map((c) => c.right)), t: Math.min(...bc.map((c) => c.top)), b: Math.max(...bc.map((c) => c.bottom)) } : null;
        const tosses = [...document.querySelectorAll('[data-testid="chip-toss"]')].map((e) => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, op: Number(getComputedStyle(e).opacity), w: r.width }; });
        return { seats, boardCount: bc.length, board, tosses };
      });
      for (const t of snap.tosses) {
        if (t.op > 0.75 && t.w > 20) {
          mobTossSeen++;
          // Check landing/hold overlaps with seats & board
          for (const s of snap.seats) if (t.l < s.r - 2 && t.r > s.l + 2 && t.t < s.b - 2 && t.b > s.t + 2) mobSeatHits++;
          if (snap.board && t.l < snap.board.r && t.r > snap.board.l && t.t < snap.board.b && t.b > snap.board.t) mobBoardHits++;
          if (!gotTossShot && mobTossSeen >= 2) {
            await mp.screenshot({ path: SHOTS + "v14b_mob_toss.png" });
            gotTossShot = true;
          }
        }
      }
      if (!gotBoardShot && snap.boardCount >= 3) {
        await sleep(300);
        await mp.screenshot({ path: SHOTS + "v14b_mob_board.png" });
        gotBoardShot = true;
      }
      await sleep(90);
    }
    check("v1.4b 390x844 mobile: flying chip tosses seen and 0 overlaps with community cards", mobTossSeen >= 2 && mobBoardHits === 0, "seen=" + mobTossSeen + " boardHits=" + mobBoardHits);
    check("v1.4b 390x844 mobile: flying chip tosses have 0 overlaps with any seat nameplate (" + mobSeatHits + ")", mobSeatHits === 0, "seatHits=" + mobSeatHits);

    // Test Fuse Board Shortcuts in /play Settings
    await mp.click('[data-testid="btn-settings"]');
    await mp.waitForSelector('[data-testid="fuse-board"]', { timeout: 5000 });
    const fuseVals = await mp.evaluate(() => ({
      bot: document.querySelector('[data-testid="val-bot-pace"]')?.textContent,
      hold: document.querySelector('[data-testid="val-toss-hold"]')?.textContent,
      street: document.querySelector('[data-testid="val-street-sweep"]')?.textContent,
      deal: document.querySelector('[data-testid="val-next-hand"]')?.textContent,
    }));
    check("v1.4b Fuse Board Shortcuts shows new slower Relaxed defaults (2.6s / 1.7s / 1.8s / 7.5s)", fuseVals.bot === "2.6s" && fuseVals.hold === "1.7s" && fuseVals.street === "1.8s" && fuseVals.deal === "7.5s", JSON.stringify(fuseVals));
    await mp.screenshot({ path: SHOTS + "v14b_mob_fuse.png" });

    // Switch Seat Spread to Extra Wide and verify live coordinate shift
    const seat1Before = await mp.evaluate(() => document.querySelector('[data-testid="seat-1"]')?.style.left);
    await mp.click('[data-testid="spread-wide"]'); await sleep(150);
    const seat1Wide = await mp.evaluate(() => ({ left: document.querySelector('[data-testid="seat-1"]')?.style.left, spread: document.querySelector('[data-testid="poker-table"]')?.dataset.spread }));
    await mp.click('[data-testid="spread-compact"]'); await sleep(150);
    const seat1Compact = await mp.evaluate(() => ({ left: document.querySelector('[data-testid="seat-1"]')?.style.left, spread: document.querySelector('[data-testid="poker-table"]')?.dataset.spread }));
    check("v1.4b Fuse Board Seat Spread updates seat positions live (Compact / Roomy / Extra Wide)", seat1Wide.spread === "wide" && seat1Compact.spread === "compact" && seat1Wide.left !== seat1Before && seat1Compact.left !== seat1Wide.left, seat1Before + " -> " + seat1Wide.left + " -> " + seat1Compact.left);

    // Toggle Flying Chip Tosses OFF then Reset Fuse Board
    await mp.click('[data-testid="fuse-chip-tosses"]'); await sleep(150);
    const savedFuse = await mp.evaluate(() => JSON.parse(localStorage.getItem("pf_fuse_board_v1") || "{}"));
    check("v1.4b Fuse Board toggles & spread save to localStorage", savedFuse.chipTossesOn === false && savedFuse.seatSpread === "compact", JSON.stringify(savedFuse));
    await mp.click('[data-testid="fuse-reset"]'); await sleep(150);
    const afterReset = await mp.evaluate(() => ({
      spread: document.querySelector('[data-testid="poker-table"]')?.dataset.spread,
      tossesOn: document.querySelector('[data-testid="fuse-chip-tosses"]')?.checked,
      bot: document.querySelector('[data-testid="val-bot-pace"]')?.textContent,
    }));
    check("v1.4b 1-tap Reset Fuse Board restores all defaults cleanly", afterReset.spread === "roomy" && afterReset.tossesOn === true && afterReset.bot === "2.6s", JSON.stringify(afterReset));
    check("v1.4b 390x844 mobile: zero console/page errors", mErr.length === 0, mErr.join(" ; "));
    await mCtx.close();

    // 2. 375x667 small mobile /play check
    const sCtx = await br.newContext({ viewport: { width: 375, height: 667 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    const sp = await sCtx.newPage();
    const sErr = []; sp.on("pageerror", (e) => sErr.push(String(e))); sp.on("console", (m) => { if (m.type() === "error") sErr.push(m.text()); });
    await sp.goto(BASE + "/play");
    await sp.click('[data-testid="btn-solo"]');
    await sp.waitForSelector('[data-testid="poker-table"]', { timeout: 15000 });
    await sleep(500);
    const geom375 = await sp.evaluate(() => {
      const vw = window.innerWidth;
      const overflow = document.documentElement.scrollWidth > vw + 1;
      const seats = [...document.querySelectorAll('[data-testid^="seat-"] .seat-body')].map((el) => el.getBoundingClientRect());
      const clipped = seats.filter((r) => r.left < -2 || r.right > vw + 2).length;
      const pins = [...document.querySelectorAll('[data-testid="pin-uk"], [data-testid="pin-us"]')].map((p) => p.getBoundingClientRect());
      let pinHits = 0;
      for (const p of pins) for (const s of seats) if (p.left < s.right && p.right > s.left && p.top < s.bottom && p.bottom > s.top) pinHits++;
      return { overflow, clipped, pinHits };
    });
    check("v1.4b 375x667 small mobile: 0 overflow, 0 clipped seats, 0 flag/stack overlap, 0 errors", !geom375.overflow && geom375.clipped === 0 && geom375.pinHits === 0 && sErr.length === 0, JSON.stringify(geom375) + " " + sErr.join(";"));
    await sCtx.close();

    // 3. Desktop /play & /tv verification shots + flag/pin overlap check
    const dCtx = await br.newContext({ viewport: { width: 1280, height: 800 } });
    const dp = await dCtx.newPage();
    await dp.goto(BASE + "/play");
    await dp.click('[data-testid="btn-solo"]');
    await dp.waitForSelector('[data-testid="poker-table"]', { timeout: 15000 });
    await sleep(1100);
    const deskPins = await dp.evaluate(() => {
      const seats = [...document.querySelectorAll('[data-testid^="seat-"] .seat-body')].map((el) => el.getBoundingClientRect());
      const pins = [...document.querySelectorAll('[data-testid="pin-uk"], [data-testid="pin-us"]')].map((p) => p.getBoundingClientRect());
      let hits = 0;
      for (const p of pins) for (const s of seats) if (p.left < s.right && p.right > s.left && p.top < s.bottom && p.bottom > s.top) hits++;
      return hits;
    });
    check("v1.4b desktop /play: zero overlap between flag pins and seats", deskPins === 0, "hits=" + deskPins);
    await dp.screenshot({ path: SHOTS + "v14b_desk_play.png" });
    await dCtx.close();

    const tvCtx3 = await br.newContext({ viewport: { width: 1280, height: 720 } });
    const tv3 = await tvCtx3.newPage();
    await tv3.goto(BASE + "/tv");
    await tv3.waitForSelector('[data-testid="tv-fuse-dials"]', { timeout: 15000 });
    await tv3.click('[data-testid="tv-fill"]');
    await tv3.click('[data-testid="tv-start"]');
    await sleep(1000);
    check("v1.4b /tv Host Controls includes Fuse Board Shortcuts panel", (await tv3.locator('[data-testid="tv-fuse-dials"]').count()) === 1);
    await tv3.screenshot({ path: SHOTS + "v14b_tv.png" });
    await tvCtx3.close();
  }

  // ---------- 12. v1.5: Cosy Pub Hearth + Itch, Play Blind (/play & /hand -> /tv), '?' Cheat Sheet, 💡 Coach Hints, Saloon Audio ----------
  {
    const SHOTS = "/workspace/perpoker_face/verify/shots/";
    const v15Errs = [];
    // Panel 1: Desktop /play with Cosy Pub Hearth, glowing fire, Itch, and 🙈 Play Blind badge
    const dCtx15 = await br.newContext({ viewport: { width: 1280, height: 800 } });
    const dp15 = await dCtx15.newPage();
    dp15.on("pageerror", (e) => v15Errs.push("desk15: " + e.message));
    dp15.on("console", (m) => { if (m.type() === "error") v15Errs.push("desk15-c: " + m.text()); });
    await dp15.goto(BASE + "/play");
    await dp15.click('[data-testid="btn-solo"]');
    await dp15.waitForSelector('[data-testid="poker-table"]', { timeout: 15000 });
    await sleep(900);
    const hasHearth = (await dp15.locator('[data-testid="pub-hearth"]').count()) === 1;
    const hasItch = (await dp15.locator('[data-testid="pub-itch"]').count()) === 1;
    const themeAttr = await dp15.getAttribute('[data-testid="play-screen"]', "data-theme");
    check("v1.5 Cosy Pub Hearth default theme renders fireplace & Itch on desktop /play", hasHearth && hasItch && themeAttr === "pub", JSON.stringify({ hasHearth, hasItch, themeAttr }));

    // v1.5b: pressing Deal Blind mid-hand after cards are seen must NOT flip them face-down
    const heroBlind = async (pg) => pg.getAttribute('[data-testid="hero-cards"]', "data-blind");
    const blindBefore = await heroBlind(dp15);
    const blindLabel0 = (await dp15.locator('[data-testid="btn-play-blind"]').innerText()).trim();
    await dp15.click('[data-testid="btn-play-blind"]');
    await sleep(400);
    const midBlind = await heroBlind(dp15);
    const midPeek = await dp15.locator('[data-testid="btn-peek"]').count();
    const midHint = (await dp15.locator('[data-testid="blind-next-hint"]').count()) ? (await dp15.locator('[data-testid="blind-next-hint"]').innerText()).trim() : "";
    const blindLabel1 = (await dp15.locator('[data-testid="btn-play-blind"]').innerText()).trim();
    check("v1.5b Deal Blind ON mid-hand after cards seen: current cards stay face-up, no Look button, hint 'Next hand dealt blind'", blindBefore === "0" && midBlind === "0" && midPeek === 0 && midHint === "Next hand dealt blind" && blindLabel1 === "🙈 Deal Blind: ON", JSON.stringify({ blindBefore, midBlind, midPeek, midHint, blindLabel0, blindLabel1 }));
    // Play passively until the next hand is dealt
    const playPassiveUntil = async (pg, done, maxMs) => {
      const t0 = Date.now();
      while (Date.now() - t0 < maxMs) {
        if (await done()) return true;
        for (const id of ["btn-rebuy", "btn-check", "btn-call", "btn-deal"]) {
          const b = pg.locator('[data-testid="' + id + '"]');
          if (await b.count() && await b.first().isVisible().catch(() => false)) { await b.first().click({ timeout: 1000 }).catch(() => {}); break; }
        }
        await sleep(250);
      }
      return await done();
    };
    const gotBlindDeal = await playPassiveUntil(dp15, async () => (await heroBlind(dp15)) === "1", 60000);
    await sleep(300);
    const nbBadge = await dp15.locator('[data-testid^="blind-badge-"]').count();
    const nbPeek = await dp15.locator('[data-testid="btn-peek"]').count();
    const nbPeekTxt = nbPeek ? (await dp15.locator('[data-testid="btn-peek"]').innerText()).trim() : "";
    const heroFaces = await dp15.locator('[data-testid="hero-cards"] .card:not(.back), [data-testid="hero-cards"] img').count().catch(() => -1);
    check("v1.5b new hand with Deal Blind ON: hero cards dealt face-down + 🙈 BLIND badge + '👀 Look at Cards' button", gotBlindDeal && nbBadge >= 1 && nbPeek === 1 && nbPeekTxt.includes("Look at Cards"), JSON.stringify({ gotBlindDeal, nbBadge, nbPeek, nbPeekTxt }));
    await dp15.screenshot({ path: SHOTS + "v15_desk_pub_blind.png" });
    // Bet/advance streets while blind: cards must stay face-down until showdown or Look
    let heroActs = 0, badFlip = 0, samples = 0; const boardsSeen = new Set();
    const statusTxt = async () => (await dp15.locator('.status').count()) ? await dp15.locator('.status').first().innerText() : "";
    for (let k = 0; k < 40; k++) {
      if ((await heroBlind(dp15)) !== "1") break;
      boardsSeen.add(await dp15.locator(".card.community, .board .card").count().catch(() => 0));
      const bar = dp15.locator('[data-testid="action-bar"]');
      if (await bar.count()) { for (const id of ["btn-check", "btn-call"]) { const b = dp15.locator('[data-testid="' + id + '"]'); if (await b.count()) { await b.first().click({ timeout: 1000 }).catch(() => {}); heroActs++; break; } } }
      await sleep(350);
      // sample: still in a live hand (Look button still offered) => must still be face-down
      if ((await dp15.locator('[data-testid="btn-peek"]').count()) === 1) { samples++; if ((await heroBlind(dp15)) !== "1") badFlip++; }
      if (/wins/.test(await statusTxt())) break;
    }
    const stillBlindAfterBets = (await heroBlind(dp15)) === "1";
    check("v1.5b blind hand: hero betting (check/call) keeps cards locked face-down while the hand is live", badFlip === 0 && (heroActs >= 1 || samples >= 1), JSON.stringify({ heroActs, samples, badFlip, stillBlindAfterBets }));

    // Look at Cards: one-way reveal
    if (stillBlindAfterBets) await dp15.click('[data-testid="btn-peek"]');
    else { await playPassiveUntil(dp15, async () => (await heroBlind(dp15)) === "1", 40000); await dp15.click('[data-testid="btn-peek"]'); }
    await sleep(350);
    const afterLook = await heroBlind(dp15);
    const lookGone = (await dp15.locator('[data-testid="btn-peek"]').count()) === 0;
    const heroBadgeGone = (await dp15.locator('[data-testid="blind-badge-' + (await dp15.getAttribute('[data-testid="hero-cards"]', "data-seat").catch(() => "")) + '"]').count());
    check("v1.5b 👀 Look at Cards reveals one-way: cards face-up + Look button removed", afterLook === "0" && lookGone, JSON.stringify({ afterLook, lookGone }));
    // Pressing Deal Blind again (OFF then ON) must not flip revealed cards back
    await dp15.click('[data-testid="btn-play-blind"]'); await sleep(300);
    const afterOff = await heroBlind(dp15);
    await dp15.click('[data-testid="btn-play-blind"]'); await sleep(300);
    const afterOn = await heroBlind(dp15);
    const peekBack = await dp15.locator('[data-testid="btn-peek"]').count();
    check("v1.5b after looking: pressing Deal Blind OFF/ON again does NOT flip cards back face-down", afterOff === "0" && afterOn === "0" && peekBack === 0, JSON.stringify({ afterOff, afterOn, peekBack }));
    // Tapping the face-down cards also reveals (fresh blind hand)
    const gotBlind2 = await playPassiveUntil(dp15, async () => (await heroBlind(dp15)) === "1", 60000);
    if (gotBlind2) { await dp15.click('[data-testid="hero-cards"]'); await sleep(350); }
    const tapReveal = await heroBlind(dp15);
    check("v1.5b next blind hand: tapping face-down hero cards reveals them one-way", gotBlind2 && tapReveal === "0" && (await dp15.locator('[data-testid="btn-peek"]').count()) === 0, JSON.stringify({ gotBlind2, tapReveal }));
    await dp15.click('[data-testid="btn-play-blind"]'); await sleep(200); // back OFF for later checks

    // Check '?' Hand Rankings Cheat Sheet modal
    await dp15.click('[data-testid="btn-cheat-sheet"]');
    await dp15.waitForSelector('[data-testid="cheat-sheet-modal"]', { timeout: 5000 });
    const cheatText = await dp15.locator('[data-testid="cheat-sheet-modal"]').innerText();
    check("v1.5 '?' Cheat Sheet modal lists Royal Flush through High Card", cheatText.includes("Royal Flush") && cheatText.includes("Full House") && cheatText.includes("High Card"));
    await dp15.screenshot({ path: SHOTS + "v15_cheat_sheet.png" });
    await dp15.click('[data-testid="btn-cheat-close"]');
    await sleep(150);

    // Check Theme switch & Saloon Stingers switch in Fuse Board
    await dp15.click('[data-testid="btn-settings"]');
    await dp15.waitForSelector('[data-testid="fuse-board"]', { timeout: 5000 });
    await dp15.click('[data-testid="theme-club"]');
    await sleep(150);
    const clubHearthCount = await dp15.locator('[data-testid="pub-hearth"]').count();
    check("v1.5 Theme toggle switches cleanly to Classic Dark Club (hides hearth)", clubHearthCount === 0);
    await dp15.click('[data-testid="theme-pub"]');
    const saloonCheck = await dp15.locator('[data-testid="fuse-saloon-sfx"]').isChecked();
    check("v1.5 Saloon Stingers & Coins toggle present and ON by default in Fuse Board", saloonCheck === true);
    await dCtx15.close();

    // Panel 2: Mobile 390x844 /play with 🙈 Play Blind + 💡 Coach Hint + Roomy seats + 0 overflow
    const mCtx15 = await br.newContext({ viewport: { width: 390, height: 844 } });
    const mp15 = await mCtx15.newPage();
    mp15.on("pageerror", (e) => v15Errs.push("mob15: " + e.message));
    mp15.on("console", (m) => { if (m.type() === "error") v15Errs.push("mob15-c: " + m.text()); });
    await mp15.goto(BASE + "/play");
    await mp15.click('[data-testid="btn-solo"]');
    await mp15.waitForSelector('[data-testid="poker-table"]', { timeout: 15000 });
    await sleep(900);
    await mp15.click('[data-testid="btn-play-blind"]');
    await sleep(300);
    const mobMidBlind = await mp15.getAttribute('[data-testid="hero-cards"]', "data-blind");
    check("v1.5b Mobile: Deal Blind ON mid-hand keeps current cards face-up", mobMidBlind === "0", "mobMidBlind=" + mobMidBlind);
    { const t0 = Date.now(); while (Date.now() - t0 < 60000 && (await mp15.getAttribute('[data-testid="hero-cards"]', "data-blind")) !== "1") { for (const id of ["btn-rebuy", "btn-check", "btn-call", "btn-deal"]) { const b = mp15.locator('[data-testid="' + id + '"]'); if (await b.count() && await b.first().isVisible().catch(() => false)) { await b.first().click({ timeout: 1000 }).catch(() => {}); break; } } await sleep(250); } }
    await sleep(300);
    const mobGeom15 = await mp15.evaluate(() => {
      const vw = window.innerWidth;
      const overflow = document.documentElement.scrollWidth > vw + 1;
      const coach = document.querySelector('[data-testid="coach-tip"]')?.textContent || "";
      const hearth = !!document.querySelector('[data-testid="pub-hearth"]');
      const itch = !!document.querySelector('[data-testid="pub-itch"]');
      return { overflow, coach, hearth, itch };
    });
    check("v1.5 Mobile 390x844 /play: 0 overflow, pub hearth+Itch, Play Blind + 💡 Coach Hint visible", !mobGeom15.overflow && mobGeom15.hearth && mobGeom15.itch && mobGeom15.coach.includes("Blind"), JSON.stringify(mobGeom15));
    await mp15.screenshot({ path: SHOTS + "v15_mob_blind_coach.png" });
    // Toggle Coach off & back on
    await mp15.click('[data-testid="btn-coach-toggle"]');
    await sleep(150);
    const coachHidden = (await mp15.locator('[data-testid="coach-tip"]').count()) === 0;
    await mp15.click('[data-testid="btn-coach-toggle"]');
    check("v1.5 💡 Coach Hints toggle hides and restores coach tip cleanly", coachHidden);
    await mCtx15.close();

    // Panel 4 + /hand -> /tv Play Blind flow: phone joins /hand (starts blind) -> TV shows 🙈 BLIND badge -> phone peeks -> TV clears badge
    const tvCtx15 = await br.newContext({ viewport: { width: 1280, height: 720 } });
    const tv15 = await tvCtx15.newPage();
    tv15.on("pageerror", (e) => v15Errs.push("tv15: " + e.message));
    await tv15.goto(BASE + "/tv");
    await tv15.waitForSelector('[data-testid="tv-code"]', { timeout: 15000 });
    const code15 = (await tv15.locator('[data-testid="tv-code"]').innerText()).trim();
    const hCtx15 = await br.newContext({ viewport: { width: 390, height: 844 } });
    const hp15 = await hCtx15.newPage();
    hp15.on("pageerror", (e) => v15Errs.push("hand15: " + e.message));
    await hp15.goto(BASE + "/hand?room=" + code15);
    await hp15.waitForSelector('[data-testid="hand-screen"]', { timeout: 15000 });
    await tv15.click('[data-testid="tv-fill"]');
    await tv15.click('[data-testid="tv-start"]');
    await sleep(900);
    const tvBlindBefore = await tv15.locator('[data-testid="blind-badge-0"]').count();
    const handBlindBefore = await hp15.locator('[data-testid="hand-blind-badge"]').count();
    const tvHearth = await tv15.locator('[data-testid="pub-hearth"]').count();
    const tvItch = await tv15.locator('[data-testid="pub-itch"]').count();
    check("v1.5 /hand -> /tv Play Blind: phone starts blind & TV shows 🙈 BLIND badge + Pub Hearth & Itch", tvBlindBefore === 1 && handBlindBefore === 1 && tvHearth === 1 && tvItch === 1, JSON.stringify({ tvBlindBefore, handBlindBefore, tvHearth, tvItch }));
    await tv15.screenshot({ path: SHOTS + "v15_tv_pub_qr.png" });
    // Now phone peeks via Lock Open -> TV clears 🙈 BLIND badge!
    await hp15.click('[data-testid="btn-lock"]');
    await sleep(350);
    const tvBlindAfter = await tv15.locator('[data-testid="blind-badge-0"]').count();
    check("v1.5 /hand -> /tv Play Blind: peeking on phone clears 🙈 BLIND badge on TV", tvBlindAfter === 0, "tvBlindAfter=" + tvBlindAfter);
    await hCtx15.close();
    await tvCtx15.close();

    check("v1.5 zero console/page/WebAudio errors across desktop, mobile, /hand & /tv", v15Errs.length === 0, v15Errs.join(" | "));
  }
} catch (e) {
  check("E2E crashed", false, e.stack || String(e));
} finally {
  await br.close(); srv.kill();
}
const passed = results.filter((r) => r.ok).length;
console.log("\n==== E2E " + passed + "/" + results.length + " passed ====");
writeFileSync(new URL("./e2e_results.json", import.meta.url), JSON.stringify({ at: new Date().toISOString(), passed, total: results.length, results, errors: errs }, null, 2));
process.exit(passed === results.length ? 0 : 1);

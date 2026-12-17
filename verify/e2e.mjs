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
const srv = spawn(process.execPath, ["server-dist/index.mjs"], { cwd: new URL("..", import.meta.url).pathname, env: { ...process.env, PORT: String(PORT), PF_BOT_DELAY_MS: "350", PF_DEAL_DELAY_MS: "2000" }, stdio: ["ignore", "pipe", "pipe"] });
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
  await hand.waitForFunction(() => document.querySelectorAll('[data-testid="hole-cards"] svg[data-card]').length === 2, null, { timeout: 15000 });
  const backsBefore = await hand.locator('[data-testid="hole-cards"] svg[data-card="back"]').count();
  check("phone cards start covered (privacy cover on)", backsBefore === 2);
  await hand.click('[data-testid="btn-peek"]');
  const myCards = await hand.$$eval('[data-testid="hole-cards"] svg[data-card]', (els) => els.map((e) => e.getAttribute("data-card")));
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
    if (!(await hand.isVisible('[data-testid="btn-peek"].on'))) await hand.click('[data-testid="btn-peek"]');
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
} catch (e) {
  check("E2E crashed", false, e.stack || String(e));
} finally {
  await br.close(); srv.kill();
}
const passed = results.filter((r) => r.ok).length;
console.log("\n==== E2E " + passed + "/" + results.length + " passed ====");
writeFileSync(new URL("./e2e_results.json", import.meta.url), JSON.stringify({ at: new Date().toISOString(), passed, total: results.length, results, errors: errs }, null, 2));
process.exit(passed === results.length ? 0 : 1);

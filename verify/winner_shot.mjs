// v1.3: capture flashing-winner moments on /play, /tv and /hand
import { spawn } from "node:child_process";
import { chromium } from "playwright-core";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PORT = 38391, BASE = "http://localhost:" + PORT, OUT = new URL("./shots/", import.meta.url).pathname;
const srv = spawn("node", ["server-dist/index.mjs"], { cwd: new URL("..", import.meta.url).pathname, env: { ...process.env, PORT: String(PORT), PF_BOT_DELAY_MS: "500", PF_DEAL_DELAY_MS: "1500" }, stdio: "ignore" });
for (let i = 0; i < 40; i++) { try { await fetch(BASE + "/healthz"); break; } catch { await sleep(250); } }
const browser = await chromium.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", args: ["--no-sandbox"] }).catch(() => chromium.launch({ args: ["--no-sandbox"] }));
const got = {};
async function waitWinner(page, sel, file, ms = 90000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (await page.locator(sel).count()) { await sleep(350); if (await page.locator(sel).count()) { await page.screenshot({ path: OUT + file }); return true; } }
    // act for the human when it's our turn
    if (await page.isVisible('[data-testid="btn-rebuy"]')) await page.click('[data-testid="btn-rebuy"]').catch(() => {});
    for (const b of ["btn-check", "btn-call"]) { const l = page.locator('[data-testid="' + b + '"]'); if (await l.count() && await l.isEnabled().catch(() => false)) { await l.click().catch(() => {}); break; } }
    await sleep(150);
  }
  return false;
}
try {
  const play = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await play.goto(BASE + "/play");
  await play.click('[data-testid="btn-solo"]');
  got.play = await waitWinner(play, ".seat.winner", "v13_play_winner.png");
  const tv = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tv.goto(BASE + "/tv");
  await sleep(1500);
  const code = (await tv.locator('[data-testid="tv-code"]').innerText().catch(() => "")).trim().slice(-4);
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }); await ctx.addInitScript(() => localStorage.setItem("pf_name", "Gav")); const phone = await ctx.newPage();
  await phone.goto(BASE + "/hand?room=" + code);
  await sleep(1200);
  await phone.waitForSelector('[data-testid="hand-screen"]', { timeout: 15000 });
  await sleep(800);
  await tv.click('[data-testid="tv-fill"]');
  await tv.click('[data-testid="tv-start"]');
  const t0 = Date.now(); let tvOk = false, handOk = false;
  while (Date.now() - t0 < 240000 && !(tvOk && handOk)) {
    if (!tvOk && await tv.locator(".seat.winner").count()) { await sleep(300); if (await tv.locator(".seat.winner").count()) { await tv.screenshot({ path: OUT + "v13_tv_winner.png" }); tvOk = true; } }
    if (!handOk && await phone.locator(".hand-result.win, .hand-result").count()) { await sleep(300); if (await phone.locator(".hand-result").count()) { await phone.screenshot({ path: OUT + "v13_hand_winner.png" }); handOk = await phone.locator(".hand-result.win").count() > 0; if (!handOk) await phone.screenshot({ path: OUT + "v13_hand_result_lost.png" }); } }
    if (await phone.isVisible('[data-testid="btn-rebuy"]')) await phone.click('[data-testid="btn-rebuy"]').catch(() => {});
    for (const b of ["btn-check", "btn-call"]) { const l = phone.locator('[data-testid="' + b + '"]'); if (await l.count() && await l.isEnabled().catch(() => false)) { await l.click().catch(() => {}); break; } }
    await sleep(150);
  }
  got.tv = tvOk; got.hand = handOk; got.code = code;
} finally { console.log(JSON.stringify(got)); await browser.close(); srv.kill(); }

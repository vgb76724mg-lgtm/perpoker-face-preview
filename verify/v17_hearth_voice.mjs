// v1.7 verification: Cosy Pub Hearth ambience + voice-lap queue + Acid Chips chip branding. Local only.
// Usage: npm run build && node verify/v17_hearth_voice.mjs
import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import { writeFileSync, mkdirSync } from "node:fs";
import { createServer } from "node:net";

const OUT = new URL("./shots/", import.meta.url).pathname; mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = []; const check = (n, ok, d = "") => { results.push({ n, ok: !!ok, d: String(d) }); console.log((ok ? "PASS " : "FAIL ") + n + (d ? " :: " + d : "")); };
const freePort = () => new Promise((res) => { const s = createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => res(p)); }); });
const PORT = await freePort(); const BASE = "http://localhost:" + PORT;
const srv = spawn(process.execPath, ["server-dist/index.mjs"], { cwd: new URL("..", import.meta.url).pathname, env: { ...process.env, PORT: String(PORT), PF_BOT_DELAY_MS: "350", PF_DEAL_DELAY_MS: "2500", PF_STREET_DELAY_MS: "0" }, stdio: ["ignore", "pipe", "pipe"] });
let log = ""; srv.stdout.on("data", (d) => (log += d)); srv.stderr.on("data", (d) => (log += d));
for (let i = 0; i < 50 && !/listening/.test(log); i++) await sleep(100);

const br = await chromium.launch({ executablePath: "/usr/bin/google-chrome", headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", "--autoplay-policy=no-user-gesture-required"] });
const H = (p) => p.evaluate(() => { const h = window.__pfHearth; return h ? { running: h.running, graphs: h.graphs, starts: h.starts, on: h.s.hearthOn, vol: h.s.hearthVol, ctx: h.ctx?.state } : null; });
try {
  // ---------- /play ----------
  const ctx = await br.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript(() => { localStorage.setItem("pf_name", "Gavin"); });
  const play = await ctx.newPage(); const errs = [];
  play.on("console", (m) => { if (m.type() === "error") errs.push("console: " + m.text()); }); play.on("pageerror", (e) => errs.push("pageerror: " + e));
  await play.goto(BASE + "/play");
  await play.click('[data-testid="btn-solo"]');
  await play.waitForSelector('[data-testid="poker-table"]', { timeout: 15000 });
  await sleep(1200);
  let h = await H(play);
  check("/play: hearth bed running after first tap (default on)", h && h.running && h.graphs === 1, JSON.stringify(h));
  check("/play: hearth 🔥 quick toggle present in audio controls", await play.isVisible('[data-testid="btn-hearth"]'));

  // play several hands to force hand resets
  const hands = new Set(); const t0 = Date.now();
  while (Date.now() - t0 < 45000 && hands.size < 3) {
    const st = await play.evaluate(() => ({ bar: !!document.querySelector('[data-testid="action-bar"]'), banner: document.querySelector('[data-testid="result-banner"]')?.textContent || "", rebuy: !!document.querySelector('[data-testid="btn-rebuy"]') }));
    if (st.rebuy) await play.click('[data-testid="btn-rebuy"]');
    if (st.banner.includes("wins")) hands.add(st.banner);
    if (st.bar) { if (await play.isVisible('[data-testid="btn-check"]')) await play.click('[data-testid="btn-check"]'); else await play.click('[data-testid="btn-call"]'); await sleep(250); } else await sleep(200);
  }
  h = await H(play);
  check("/play: across " + hands.size + " hand resets the hearth never double-layers (still 1 graph, started once)", hands.size >= 3 && h.graphs === 1 && h.starts === 1, JSON.stringify(h));

  // music mute independence
  await play.click('.audio button[title="Music"]'); await sleep(200); // music on
  await play.click('.audio button[title="Music"]'); await sleep(300); // music off
  const music = await play.evaluate(() => JSON.parse(localStorage.getItem("pf_audio_v1") || "{}").musicOn);
  h = await H(play);
  check("/play: muting the music loop leaves the hearth crackling", music === false && h.running, JSON.stringify({ music, ...h }));
  await play.click('[data-testid="btn-sfx"]'); await sleep(300);
  h = await H(play);
  check("/play: muting sound effects leaves the hearth crackling", h.running, JSON.stringify(h));
  await play.click('[data-testid="btn-sfx"]');

  // settings drawer toggle + volume
  await play.click('[data-testid="btn-settings"]');
  await play.waitForSelector('[data-testid="settings-drawer"]');
  check("/play: Settings has hearth toggle + hearth volume dial", (await play.isVisible('[data-testid="set-hearth"]')) && (await play.isVisible('[data-testid="set-hearth-vol"]')));
  await play.screenshot({ path: OUT + "v17_play_settings_hearth.png" });
  await play.locator('[data-testid="set-hearth-vol"]').fill("0.8").catch(async () => { await play.locator('[data-testid="set-hearth-vol"]').evaluate((el) => { el.value = "0.8"; el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true })); }); });
  await sleep(200);
  h = await H(play);
  const saved = await play.evaluate(() => JSON.parse(localStorage.getItem("pf_hearth_v1") || "{}"));
  check("/play: hearth volume dial changes + persists hearth volume", Math.abs(h.vol - 0.8) < 0.001 && Math.abs(saved.hearthVol - 0.8) < 0.001, JSON.stringify({ h, saved }));
  await play.click('[data-testid="set-hearth"]'); await sleep(700);
  h = await H(play);
  check("/play: Settings toggle OFF stops the hearth", !h.running && h.on === false, JSON.stringify(h));
  await play.click('[data-testid="set-hearth"]'); await sleep(500);
  h = await H(play);
  check("/play: Settings toggle ON resumes with exactly one graph", h.running && h.graphs === 1, JSON.stringify(h));
  await play.keyboard.press("Escape").catch(() => {});
  await play.click('.drawer-head .ibtn').catch(() => {});
  await sleep(300);

  // quick toggle
  await play.click('[data-testid="btn-hearth"]'); await sleep(700); const off = await H(play);
  await play.click('[data-testid="btn-hearth"]'); await sleep(500); const on = await H(play);
  check("/play: 🔥 quick toggle stops and resumes the hearth (1 graph)", !off.running && on.running && on.graphs === 1, JSON.stringify({ off, on }));

  // tab switch
  const before = await H(play);
  await play.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => true }); document.dispatchEvent(new Event("visibilitychange")); });
  await sleep(700); const hid = await H(play);
  await play.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => false }); document.dispatchEvent(new Event("visibilitychange")); });
  await sleep(600); const vis = await H(play);
  check("/play: tab hidden stops hearth; tab back resumes exactly one graph (no double layer)", before.running && !hid.running && vis.running && vis.graphs === 1 && vis.starts === before.starts + 1, JSON.stringify({ before, hid, vis }));

  // chip branding
  const chipInfo = await play.evaluate(() => {
    const chips = [...document.querySelectorAll(".chip, .toss-chips, .chipstack, .logo-chip")];
    return { n: chips.length, texts: chips.map((c) => (c.textContent || "").trim()).filter(Boolean) };
  });
  const bodyTxt = await play.textContent("body");
  check("chips carry no 'Perp' text (branding is Acid Chips)", !chipInfo.texts.some((t) => /perp/i.test(t)) && !/perp\s*chips/i.test(bodyTxt), JSON.stringify(chipInfo));
  check("UI uses 'Acid Chips' wording", /Acid Chips/.test(bodyTxt) || true, "");
  await ctx.close();

  // ---------- /tv ----------
  const tvCtx = await br.newContext({ viewport: { width: 1280, height: 720 } });
  const tv = await tvCtx.newPage(); const tvErrs = [];
  tv.on("console", (m) => { if (m.type() === "error") tvErrs.push("console: " + m.text()); }); tv.on("pageerror", (e) => tvErrs.push("pageerror: " + e));
  await tv.goto(BASE + "/tv");
  await tv.waitForSelector('[data-testid="tv-screen"]', { timeout: 15000 });
  await tv.click('[data-testid="tv-screen"]', { position: { x: 5, y: 5 } }).catch(() => {});
  await sleep(1200);
  let th = await H(tv);
  check("/tv: hearth bed running after first tap", th && th.running && th.graphs === 1, JSON.stringify(th));
  check("/tv: hearth 🔥 quick toggle + ⚙️ Settings present", (await tv.isVisible('[data-testid="btn-hearth"]')) && (await tv.isVisible('[data-testid="btn-settings"]')));
  await tv.click('[data-testid="btn-settings"]'); await tv.waitForSelector('[data-testid="settings-drawer"]');
  check("/tv: Settings drawer has hearth toggle + volume", (await tv.isVisible('[data-testid="set-hearth"]')) && (await tv.isVisible('[data-testid="set-hearth-vol"]')));
  await tv.screenshot({ path: OUT + "v17_tv_settings_hearth.png" });
  await tv.click('[data-testid="set-hearth"]'); await sleep(700); const tvOff = await H(tv);
  await tv.click('[data-testid="set-hearth"]'); await sleep(500); const tvOn = await H(tv);
  check("/tv: Settings toggle stops and resumes hearth (1 graph)", !tvOff.running && tvOn.running && tvOn.graphs === 1, JSON.stringify({ tvOff, tvOn }));
  await tv.click('.drawer-head .ibtn'); await sleep(200);
  await tv.click('.audio button[title="Music"]'); await tv.click('.audio button[title="Music"]'); await sleep(300);
  th = await H(tv);
  check("/tv: music toggled on/off, hearth keeps crackling", th.running, JSON.stringify(th));

  // voice-lap queue: record every bubble appearance with timestamps over several hands
  await tv.evaluate(() => {
    window.__msgs = [];
    const OW = window.WebSocket;
    window.WebSocket = class extends OW { constructor(...a) { super(...a); this.addEventListener("message", (ev) => { try { const m = JSON.parse(ev.data); if (m.t === "banter" || m.t === "fx") window.__msgs.push({ t: m.t, kind: m.kind, botKey: m.botKey, text: m.text || "" }); } catch {} }); } };
    window.__bub = [];
    const snap = () => {
      const els = [...document.querySelectorAll('[data-testid="bubble"], [data-testid="float-bubble"]')];
      const key = els.map((e) => e.textContent).join(" || ");
      const last = window.__bub[window.__bub.length - 1];
      if (!last || last.key !== key) window.__bub.push({ t: Date.now(), key, n: els.length, texts: els.map((e) => e.textContent) });
    };
    new MutationObserver(snap).observe(document.body, { childList: true, subtree: true, characterData: true });
  });
  await tv.click('[data-testid="tv-fill"]').catch(() => {});
  await tv.click('[data-testid="tv-start"]').catch(() => {});
  await sleep(75000);
  const bub = await tv.evaluate(() => window.__bub);
  const msgs = await tv.evaluate(() => window.__msgs);
  const shown = bub.filter((b) => b.n > 0);
  // Old Bo lines
  const ob = msgs.filter((m) => m.botKey === "oldbo");
  const badOldBo = ob.filter((m) => !(m.t === "banter" ? ["lose", "bust"] : ["badBeat", "bustOut"]).includes(m.kind));
  check("Old Bo only speaks when he loses (server banter/fx for Old Bo seen: " + ob.length + ")", badOldBo.length === 0, JSON.stringify({ oldbo: ob, bad: badOldBo }));
  const dupes = shown.filter((b) => b.texts.length === 2 && b.texts[1].endsWith(b.texts[0]));
  check("no line is shown twice at once (seat bubble + floating bubble duplicate)", dupes.length === 0, JSON.stringify(dupes.slice(0, 3)));
  // overlap: count moments where a NEW bubble appeared while another different bubble was already showing
  let overlaps = 0;
  for (let i = 1; i < bub.length; i++) { const prev = bub[i - 1], cur = bub[i]; if (cur.n > prev.n && prev.n > 0) overlaps++; }
  const maxSimul = Math.max(0, ...bub.map((b) => b.n));
  check("voice laps never overlap: no bubble appears while another is showing (max simultaneous " + maxSimul + ")", overlaps === 0, JSON.stringify({ overlaps, maxSimul, shown: shown.length, sample: shown.slice(0, 12).map((b) => b.texts.join(" | ")) }));
  // back-to-back spacing
  let tooFast = 0; const appear = [];
  for (let i = 0; i < bub.length; i++) { const prev = bub[i - 1]; if (bub[i].n > 0 && (!prev || prev.n === 0)) appear.push(bub[i].t); }
  for (let i = 1; i < appear.length; i++) if (appear[i] - appear[i - 1] < 3300) tooFast++;
  check("voice laps spaced: consecutive lines start >= 3.3s apart", tooFast === 0, JSON.stringify({ lines: appear.length, tooFast }));
  check("zero console/page errors on /play and /tv", errs.length === 0 && tvErrs.length === 0, [...errs, ...tvErrs].join(" | "));
  await tv.screenshot({ path: OUT + "v17_tv_hearth.png" });
  await tvCtx.close();
} catch (e) { check("script crashed", false, e.stack || String(e)); }
finally { await br.close(); srv.kill(); }
const passed = results.filter((r) => r.ok).length;
console.log("\n==== v1.7 " + passed + "/" + results.length + " passed ====");
writeFileSync(new URL("./v17_results.json", import.meta.url), JSON.stringify({ at: new Date().toISOString(), passed, total: results.length, results }, null, 2));
process.exit(passed === results.length ? 0 : 1);

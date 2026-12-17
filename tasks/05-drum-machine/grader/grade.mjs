import { mkdir, readdir, stat } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { check, copyTree, exists, readText, summarize } from "../../../src/grading/helpers.mjs";
import { launchBrowser } from "../../../src/grading/browser.mjs";

const TRACKS = ["kick", "snare", "hihat", "clap"];
const PATTERNS = ["House 124", "Boom Bap 92", "Electro 132"];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Injected before any page script: counts Web Audio usage without changing behaviour.
const AUDIO_AUDIT = `(() => {
  const A = window.__audioAudit = { contexts: 0, analysers: 0, oscillators: 0, bufferSources: 0, starts: 0, analyserReads: 0, last: null };
  const wrap = (proto, name, fn) => {
    const orig = proto && proto[name];
    if (typeof orig !== "function") return;
    proto[name] = function (...args) { try { fn(this); } catch (e) {} return orig.apply(this, args); };
  };
  const sub = (name, fn) => {
    const Orig = window[name];
    if (typeof Orig !== "function") return;
    const W = { [name]: class extends Orig { constructor(...a) { super(...a); try { fn(this); } catch (e) {} } } }[name];
    window[name] = W;
    return W;
  };
  const analyserProto = window.AnalyserNode && AnalyserNode.prototype;
  const W = sub("AudioContext", (c) => { A.contexts++; A.last = c; });
  if (W) window.webkitAudioContext = W;
  sub("AnalyserNode", () => A.analysers++);
  sub("OscillatorNode", () => A.oscillators++);
  sub("AudioBufferSourceNode", () => A.bufferSources++);
  const B = window.BaseAudioContext && BaseAudioContext.prototype;
  wrap(B, "createAnalyser", () => A.analysers++);
  wrap(B, "createOscillator", () => A.oscillators++);
  wrap(B, "createBufferSource", () => A.bufferSources++);
  wrap(window.AudioScheduledSourceNode && AudioScheduledSourceNode.prototype, "start", () => A.starts++);
  for (const m of ["getByteTimeDomainData", "getFloatTimeDomainData", "getByteFrequencyData", "getFloatFrequencyData"]) {
    wrap(analyserProto, m, () => A.analyserReads++);
  }
})();`;

const AUDIT = `(() => { const A = window.__audioAudit || {}; return { contexts: A.contexts, analysers: A.analysers, oscillators: A.oscillators, bufferSources: A.bufferSources, starts: A.starts, analyserReads: A.analyserReads, state: A.last ? A.last.state : null }; })()`;
const CUR = `(() => { const a = document.getElementById("app"); return a ? { step: a.getAttribute("data-current-step"), playing: a.getAttribute("data-playing") } : null; })()`;
const GRID = `JSON.stringify(${JSON.stringify(TRACKS)}.map(t => Array.from({length:16}, (_, i) => { const b = document.querySelector('[data-track="' + t + '"][data-step="' + i + '"]'); return b ? (b.getAttribute("aria-pressed") === "true" ? 1 : 0) : 9; }).join("")))`;
const BLUR = `(() => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); return true; })()`;
const SCOPE = `(() => { const c = document.getElementById("scope"); if (!c || c.tagName !== "CANVAS") return null; const r = c.getBoundingClientRect(); let data = null; try { data = c.toDataURL(); } catch (e) {} return { w: r.width, h: r.height, cw: c.width, ch: c.height, data }; })()`;

function staticChecks(html, files) {
  const checks = [];
  const S = (id, pass, detail = "") => checks.push(check(`static:${id}`, pass, detail, "static"));
  const has = html != null;
  const src = html ?? "";
  S("index-html-exists", has, has ? "" : "index.html not found in workspace root");

  const extra = files.filter((f) => /\.(m?js|css|html?)$/i.test(f) && f.toLowerCase() !== "index.html");
  const scriptSrc = /<script[^>]*\ssrc\s*=/i.test(src);
  const cssLink = /<link[^>]*rel\s*=\s*["']?stylesheet/i.test(src);
  S("single-file", has && !scriptSrc && !cssLink && extra.length === 0, [scriptSrc && "<script src>", cssLink && "stylesheet <link>", extra.length && `extra files: ${extra.join(", ")}`].filter(Boolean).join("; "));

  const ext = [
    ...src.matchAll(/\b(?:src|href|action|poster|srcset)\s*=\s*["']?\s*((?:https?:)?\/\/[^\s"'>]+)/gi),
    ...src.matchAll(/url\(\s*["']?\s*((?:https?:)?\/\/[^)"']+)/gi),
    ...src.matchAll(/@import\s+(?:url\()?\s*["']?([^"');\s]+)/gi),
    ...src.matchAll(/(https?:\/\/(?!www\.w3\.org\/)[^\s"'<>)]+)/gi),
  ].map((m) => m[1]);
  S("no-external-urls", has && ext.length === 0, ext.slice(0, 5).join(" "));
  S("no-samples", has && !/<audio\b/i.test(src) && !/\.(wav|mp3|ogg|flac|m4a|aac)\b/i.test(src) && !/decodeAudioData/.test(src), "must synthesize, not decode samples");
  S("viewport-meta", /<meta[^>]+name\s*=\s*["']?viewport[^>]*width\s*=\s*device-width/i.test(src));
  S("uses-audiocontext", /\bAudioContext\b/.test(src));
  S("uses-analyser", /createAnalyser\s*\(|new\s+AnalyserNode\b/.test(src));
  S("uses-oscillator", /createOscillator\s*\(|new\s+OscillatorNode\b/.test(src));
  S("uses-noise-buffer", /createBuffer\s*\(|new\s+AudioBuffer\b/.test(src), "noise via AudioBuffer");
  const missingPat = PATTERNS.filter((p) => !src.includes(p));
  S("pattern-names", has && missingPat.length === 0, missingPat.length ? `missing: ${missingPat.join(", ")}` : "");
  const names = { Kick: /\bKick\b/, Snare: /\bSnare\b/, "Closed Hi-Hat": /Closed\s+Hi-?Hat/i, Clap: /\bClap\b/ };
  const missingNames = Object.entries(names).filter(([, re]) => !re.test(src)).map(([n]) => n);
  S("track-names", has && missingNames.length === 0, missingNames.length ? `missing: ${missingNames.join(", ")}` : "");
  return checks;
}

const BROWSER_IDS = [
  "loads-without-errors",
  "grid-64-steps",
  "step-click-toggles",
  "controls-and-readouts",
  "pattern-boom-bap-92",
  "space-starts-playback",
  "space-stops-playback",
  "mute-toggles",
  "scope-live",
  "mobile-390-no-overflow",
  "no-network-requests",
];

async function browserChecks(ctx, fileUrl, screensDir, metrics, notes) {
  const results = new Map();
  const B = (id, pass, detail = "") => results.set(id, check(`browser:${id}`, pass, detail, "browser"));
  let browser;
  try {
    browser = await launchBrowser();
    const page = await browser.newPage({ width: 1280, height: 860 });
    await page.send("Page.addScriptToEvaluateOnNewDocument", { source: AUDIO_AUDIT });
    await page.goto(fileUrl, { waitMs: 600 });
    const hasApp = await page.eval(`!!document.getElementById("app")`);
    B("loads-without-errors", hasApp && page.consoleErrors.length === 0, !hasApp ? "#app missing" : page.consoleErrors.slice(0, 3).join(" | "));

    const grid = await page.eval(`(() => { const all = [...document.querySelectorAll("button[data-track][data-step]")]; const ok = ${JSON.stringify(TRACKS)}.every(t => Array.from({length:16}, (_, i) => document.querySelector('button[data-track="' + t + '"][data-step="' + i + '"]')).every(b => b && /^(true|false)$/.test(b.getAttribute("aria-pressed") || ""))); return { n: all.length, ok }; })()`);
    B("grid-64-steps", grid.n === 64 && grid.ok, `found ${grid.n} step buttons, all tracks/steps with aria-pressed=${grid.ok}`);

    {
      const sel = '[data-track="snare"][data-step="5"]';
      const read = () => page.eval(`(() => { const b = document.querySelector(${JSON.stringify(sel)}); return b ? b.getAttribute("aria-pressed") : null; })()`);
      const a0 = await read();
      await page.click(sel);
      await sleep(80);
      const a1 = await read();
      await page.click(sel);
      await sleep(80);
      const a2 = await read();
      B("step-click-toggles", a0 != null && a1 !== a0 && a2 === a0 && /^(true|false)$/.test(a1 ?? ""), `aria-pressed ${a0} -> ${a1} -> ${a2}`);
    }

    {
      const r = await page.eval(`(() => {
        const q = (s) => document.querySelector(s);
        const bpm = q("#bpm"), sw = q("#swing");
        if (!bpm || !sw) return { err: "#bpm or #swing missing" };
        const set = (el, v) => { el.value = v; el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true })); };
        const range = [bpm.type, bpm.min, bpm.max, sw.type, sw.min, sw.max].join(",");
        set(bpm, 150); set(sw, 30);
        const bt = (q("#bpm-value") || {}).textContent || "", st = (q("#swing-value") || {}).textContent || "";
        const missing = ${JSON.stringify(TRACKS)}.filter(t => !q('button[data-mute="' + t + '"]') || !q('input[type="range"][data-volume="' + t + '"]'));
        const play = !!q("button#play");
        set(sw, 0);
        return { range, bt, st, missing, play };
      })()`);
      const pass = !r.err && r.range === "range,60,200,range,0,60" && /\b150\b/.test(r.bt) && /\b30\b/.test(r.st) && r.missing.length === 0 && r.play;
      B("controls-and-readouts", pass, r.err ?? `ranges=${r.range} bpmText=${JSON.stringify(r.bt.trim())} swingText=${JSON.stringify(r.st.trim())} missingMuteOrVolume=${r.missing.join(",")} play=${r.play}`);
    }

    {
      const okPat = await page.eval(`${JSON.stringify(PATTERNS)}.every(p => document.querySelector('button[data-pattern="' + p + '"]'))`);
      let detail = "pattern buttons missing";
      let pass = false;
      if (okPat) {
        await page.click('[data-pattern="House 124"]');
        await sleep(120);
        const g1 = await page.eval(GRID);
        const b1 = await page.eval(`document.getElementById("bpm")?.value`);
        await page.click('[data-pattern="Boom Bap 92"]');
        await sleep(120);
        const g2 = await page.eval(GRID);
        const b2 = await page.eval(`document.getElementById("bpm")?.value`);
        const t2 = await page.eval(`document.getElementById("bpm-value")?.textContent ?? ""`);
        const active = (JSON.parse(g2).join("").match(/1/g) ?? []).length;
        pass = b1 === "124" && b2 === "92" && /\b92\b/.test(t2) && g1 !== g2 && active > 0;
        detail = `House bpm=${b1}, BoomBap bpm=${b2} readout=${JSON.stringify(t2.trim())} gridChanged=${g1 !== g2} activeSteps=${active}`;
      }
      B("pattern-boom-bap-92", pass, detail);
    }

    // Playback via Space. Load House 124 so there is something to hear.
    await page.click('[data-pattern="House 124"]');
    await sleep(100);
    await page.eval(BLUR);
    const before = await page.eval(AUDIT);
    await page.press(" ");
    // The audio clock can take a moment to start in headless Chrome; wait (max 2.5s) for the first step.
    const t0 = Date.now();
    while (Date.now() - t0 < 2500) {
      const c = await page.eval(CUR);
      if (/^(?:[0-9]|1[0-5])$/.test(c?.step ?? "")) break;
      await sleep(50);
    }
    metrics.firstStepMs = Date.now() - t0;
    const samples = [];
    const scopeShots = [];
    for (let i = 0; i < 8; i++) {
      await sleep(100);
      samples.push(await page.eval(CUR));
      if (i === 3 || i === 6) scopeShots.push(await page.eval(SCOPE));
    }
    const during = await page.eval(AUDIT);
    await page.screenshot(path.join(screensDir, "desktop-playing.png"));
    metrics.screenshots.push(path.join(screensDir, "desktop-playing.png"));
    {
      const steps = samples.map((s) => s?.step);
      const distinct = new Set(steps.filter((s) => /^(?:[0-9]|1[0-5])$/.test(s ?? ""))).size;
      const playing = samples.every((s) => s?.playing === "true");
      const started = (during.starts ?? 0) - (before.starts ?? 0);
      const pass = distinct >= 3 && playing && during.contexts >= 1 && during.state === "running" && started > 0;
      B("space-starts-playback", pass, `steps=${steps.join(",")} data-playing=${samples.map((s) => s?.playing).join(",")} contexts=${during.contexts} ctxState=${during.state} sourceStarts=+${started}`);
    }

    {
      const sc = scopeShots[0];
      const sized = sc && sc.w > 0 && sc.h > 0 && sc.cw > 0 && sc.ch > 0;
      const changed = sc && scopeShots[1] && sc.data && scopeShots[1].data && sc.data !== scopeShots[1].data;
      const reads = (during.analyserReads ?? 0) - (before.analyserReads ?? 0);
      B("scope-live", sized && changed && during.analysers >= 1 && reads > 0, sc ? `size=${sc.w}x${sc.h} analysers=${during.analysers} analyserReads=+${reads} pixelsChanged=${Boolean(changed)}` : "canvas#scope missing");
    }

    {
      await page.eval(BLUR);
      await page.press(" ");
      await sleep(350);
      const a = await page.eval(CUR);
      const au1 = await page.eval(AUDIT);
      await sleep(450);
      const b = await page.eval(CUR);
      const au2 = await page.eval(AUDIT);
      const pass = a?.step === "-1" && b?.step === "-1" && a?.playing === "false" && b?.playing === "false" && au2.starts === au1.starts;
      B("space-stops-playback", pass, `after stop: step=${a?.step}/${b?.step} playing=${a?.playing}/${b?.playing} newSourceStarts=${(au2.starts ?? 0) - (au1.starts ?? 0)}`);
    }

    {
      const read = (t) => page.eval(`document.querySelector('[data-mute="${t}"]')?.getAttribute("aria-pressed") ?? null`);
      const out = [];
      for (const t of ["kick", "clap"]) {
        const m0 = await read(t);
        await page.click(`[data-mute="${t}"]`);
        await sleep(60);
        const m1 = await read(t);
        await page.click(`[data-mute="${t}"]`);
        await sleep(60);
        const m2 = await read(t);
        out.push({ t, ok: m0 === "false" && m1 === "true" && m2 === "false", s: `${t}:${m0}->${m1}->${m2}` });
      }
      B("mute-toggles", out.every((o) => o.ok), out.map((o) => o.s).join(" "));
    }

    await page.screenshot(path.join(screensDir, "desktop.png"));
    metrics.screenshots.push(path.join(screensDir, "desktop.png"));

    // Mobile layout.
    await page.setViewport(390, 844, true);
    await sleep(400);
    const ov = await page.eval(`({ sw: document.documentElement.scrollWidth, bw: document.body ? document.body.scrollWidth : 0, iw: window.innerWidth })`);
    await page.screenshot(path.join(screensDir, "mobile-390.png"), { fullPage: true });
    metrics.screenshots.push(path.join(screensDir, "mobile-390.png"));
    B("mobile-390-no-overflow", Math.max(ov.sw, ov.bw) <= 391, `scrollWidth=${ov.sw} body=${ov.bw} innerWidth=${ov.iw}`);

    const ext = page.requests.filter((u) => !/^(file|data|blob|about):/i.test(u));
    B("no-network-requests", ext.length === 0, ext.slice(0, 5).join(" "));
    // Errors raised at any point during the session count against load cleanliness.
    if (page.consoleErrors.length && results.get("loads-without-errors")?.pass) {
      B("loads-without-errors", false, `console errors during use: ${page.consoleErrors.slice(0, 3).join(" | ")}`);
    }
    metrics.consoleErrors = page.consoleErrors.length;
  } catch (err) {
    notes.push(`browser session error: ${String(err?.message ?? err).slice(0, 400)}`);
  } finally {
    await browser?.close();
  }
  return BROWSER_IDS.map((id) => results.get(id) ?? check(`browser:${id}`, false, "not reached (earlier error)", "browser"));
}

export default async function grade(ctx) {
  await copyTree(ctx.workspace, ctx.scratchDir);
  const screensDir = path.join(ctx.scratchDir, "screens");
  await mkdir(screensDir, { recursive: true });
  const file = path.join(ctx.scratchDir, "index.html");
  const html = await readText(file);
  const files = (await readdir(ctx.scratchDir)).filter((f) => !f.startsWith(".") && f !== "screens");
  const metrics = { screenshots: [] };
  const notes = [];
  if (html != null) metrics.fileSizeKB = Math.round(((await stat(file)).size / 1024) * 10) / 10;

  const checks = staticChecks(html, files);
  if (html != null && (await exists(file))) {
    checks.push(...(await browserChecks(ctx, pathToFileURL(file).href, screensDir, metrics, notes)));
  } else {
    checks.push(...BROWSER_IDS.map((id) => check(`browser:${id}`, false, "index.html missing", "browser")));
  }
  return summarize(checks, { metrics, notes });
}

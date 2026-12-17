import { mkdir, readdir, stat } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { check, copyTree, readText, summarize } from "../../../src/grading/helpers.mjs";
import { launchBrowser } from "../../../src/grading/browser.mjs";

const INPUT_IDS = ["price-input", "price-cached", "price-output", "prompt-tokens", "cached-pct", "output-tokens", "requests-per-day", "days-per-month", "subscription"];
const OUTPUT_IDS = ["cost-per-request", "cost-monthly", "breakeven", "tier"];
const LONG_DOC = "Long doc / 300k";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Grader-side model of the pricing rules stated in prompt.md.
export function expected(v) {
  const P = v["prompt-tokens"];
  const tier = P > 272000 ? 2 : P > 100000 ? 1 : 0;
  const inMult = [1, 1.25, 2][tier];
  const outMult = [1, 1, 1.5][tier];
  const cached = P * (v["cached-pct"] / 100);
  const input = (((P - cached) * v["price-input"] + cached * v["price-cached"]) / 1e6) * inMult;
  const output = ((v["output-tokens"] * v["price-output"]) / 1e6) * outMult;
  const perRequest = input + output;
  const monthly = perRequest * v["requests-per-day"] * v["days-per-month"];
  const breakeven = perRequest > 0 ? v.subscription / perRequest : Infinity;
  return { perRequest, monthly, breakeven, tier };
}

const BASE = {
  "price-input": 3, "price-cached": 0.3, "price-output": 15,
  "prompt-tokens": 42000, "cached-pct": 35, "output-tokens": 1800,
  "requests-per-day": 250, "days-per-month": 22, "subscription": 200,
};

const near = (a, e, abs = 0.005) => Number.isFinite(a) && Math.abs(a - e) <= Math.max(abs, Math.abs(e) * 1e-6);

const SET = (vals) => `(async () => {
  const vals = ${JSON.stringify(vals)};
  for (const [id, v] of Object.entries(vals)) {
    const el = document.getElementById(id);
    if (!el) return { err: "missing #" + id };
    el.focus();
    el.value = String(v);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  await new Promise((r) => setTimeout(r, 120));
  return { ok: true };
})()`;
const READ = `(() => { const o = {}; for (const id of ${JSON.stringify(OUTPUT_IDS)}) { const el = document.getElementById(id); o[id] = el ? el.getAttribute("data-value") : null; } return o; })()`;
const READ_INPUTS = `(() => { const o = {}; for (const id of ${JSON.stringify(INPUT_IDS)}) { const el = document.getElementById(id); o[id] = el ? Number(el.value) : NaN; } return o; })()`;
const THEME = `(() => {
  const rgba = (c) => { const cv = document.createElement("canvas"); cv.width = cv.height = 1; const x = cv.getContext("2d"); x.clearRect(0, 0, 1, 1); x.fillStyle = "rgba(0,0,0,0)"; x.fillStyle = c; x.fillRect(0, 0, 1, 1); return Array.from(x.getImageData(0, 0, 1, 1).data); };
  const b = rgba(getComputedStyle(document.body).backgroundColor), h = rgba(getComputedStyle(document.documentElement).backgroundColor);
  const c = b[3] > 0 ? b : h[3] > 0 ? h : [255, 255, 255, 255];
  const a = c[3] / 255, mix = c.slice(0, 3).map((v) => v * a + 255 * (1 - a));
  const lin = mix.map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  const L = 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
  const t = document.getElementById("theme-toggle");
  const label = t ? ((t.textContent || "").trim() || t.getAttribute("aria-label") || "") : null;
  return { L: Math.round(L * 1000) / 1000, label };
})()`;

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
  const fw = src.match(/\b(?:React(?:DOM)?\.|createRoot\(|Vue\.|createApp\(|angular\.|jQuery|\$\(\s*document|tailwind|bootstrap(?:\.min)?\.(?:css|js)|new\s+Chart\s*\(|d3\.(?:select|scale)|htmx|alpinejs|x-data=)|^\s*import\s[^;]*\sfrom\s|\bimport\s*\(\s*["']/im);
  S("no-frameworks", has && !fw, fw ? `found: ${fw[0].trim()}` : "");
  S("viewport-meta", /<meta[^>]+name\s*=\s*["']?viewport[^>]*width\s*=\s*device-width/i.test(src));
  const idRe = (id) => new RegExp(`id\\s*=\\s*["']?${id.replace(/[-/]/g, "\\$&")}(?![\\w-])`);
  const missIn = INPUT_IDS.filter((id) => !idRe(id).test(src));
  S("input-ids", has && missIn.length === 0, missIn.length ? `missing: ${missIn.join(", ")}` : "");
  const missOut = [...OUTPUT_IDS, "chart"].filter((id) => !idRe(id).test(src));
  const hasValueHook = /data-value|dataset\.value/.test(src);
  const hasBarHook = /data-bar|dataset\.bar/.test(src);
  S("output-ids", has && missOut.length === 0 && hasValueHook && hasBarHook, [missOut.length && `missing: ${missOut.join(", ")}`, !hasValueHook && "no data-value", !hasBarHook && "no data-bar"].filter(Boolean).join("; "));
  const presets = new Set([...src.matchAll(/data-preset\s*=\s*["']([^"']+)["']/g)].map((m) => m[1]));
  S("presets", has && src.includes(LONG_DOC) && /data-preset|dataset\.preset/.test(src), `data-preset values in markup: ${[...presets].join(" | ") || "(generated by script)"}`);
  S("theme-toggle", /theme-toggle/.test(src) && /<button|createElement\(\s*["']button/i.test(src));
  S("handles-prefers-color-scheme", /prefers-color-scheme/.test(src), "media query or matchMedia for the OS default");
  return checks;
}

async function browserChecks(fileUrl, screensDir, metrics, notes) {
  const results = new Map();
  const B = (id, pass, detail = "") => results.set(id, check(`browser:${id}`, pass, detail, "browser"));
  const errors = [];
  const requests = [];
  let browser;
  try {
    browser = await launchBrowser();

    // --- math + cliffs (light OS) ---
    const page = await browser.newPage({ width: 1280, height: 900, colorScheme: "light" });
    await page.goto(fileUrl, { waitMs: 500 });
    {
      const s = await page.eval(SET(BASE));
      const got = await page.eval(READ);
      const exp = expected(BASE);
      const chart = await page.eval(`(() => { const c = document.getElementById("chart"); if (!c) return null; const bars = [...c.querySelectorAll("[data-bar]")].map(b => ({ k: b.getAttribute("data-bar"), v: Number(b.getAttribute("data-value")) })); return bars; })()`);
      const cur = chart?.find((b) => b.k === "current");
      const okBars = chart && chart.length >= 3 && new Set(chart.map((b) => b.k)).size >= 3 && chart.every((b) => Number.isFinite(b.v)) && cur && near(cur.v, exp.monthly);
      const okMath = !s.err && near(Number(got["cost-per-request"]), exp.perRequest) && near(Number(got["cost-monthly"]), exp.monthly) && near(Number(got.breakeven), exp.breakeven, 1) && Number(got.tier) === 0;
      B("baseline-math", okMath && okBars, s.err ?? `got ${JSON.stringify(got)} expected per=${exp.perRequest} monthly=${exp.monthly} breakeven=${exp.breakeven.toFixed(3)} tier=0; bars=${JSON.stringify(chart)}`);
    }
    {
      const rows = [];
      for (const P of [100000, 100001, 272000, 272001]) {
        const v = { ...BASE, "prompt-tokens": P };
        await page.eval(SET({ "prompt-tokens": P }));
        const got = await page.eval(READ);
        const exp = expected(v);
        const ok = Number(got.tier) === exp.tier && near(Number(got["cost-per-request"]), exp.perRequest) && near(Number(got["cost-monthly"]), exp.monthly);
        rows.push({ ok, s: `P=${P}: tier ${got.tier}/${exp.tier} per ${got["cost-per-request"]}/${exp.perRequest.toFixed(6)}` });
      }
      let longOk = false;
      let longDetail = `[data-preset="${LONG_DOC}"] missing`;
      const presetCount = await page.eval(`new Set([...document.querySelectorAll("button[data-preset]")].map(b => b.getAttribute("data-preset"))).size`);
      if (presetCount < 3) longDetail = `only ${presetCount} preset buttons (need >= 3)`;
      else if (await page.click(`[data-preset="${LONG_DOC}"]`)) {
        await sleep(150);
        const inputs = await page.eval(READ_INPUTS);
        const got = await page.eval(READ);
        const exp = expected(inputs);
        longOk = inputs["prompt-tokens"] === 300000 && Number(got.tier) === 2 && exp.tier === 2 && near(Number(got["cost-per-request"]), exp.perRequest) && near(Number(got["cost-monthly"]), exp.monthly);
        longDetail = `preset: prompt=${inputs["prompt-tokens"]} tier=${got.tier} per ${got["cost-per-request"]}/${exp.perRequest.toFixed(6)} monthly ${got["cost-monthly"]}/${exp.monthly.toFixed(4)}`;
      }
      B("surcharge-cliffs", rows.every((r) => r.ok) && longOk, [...rows.map((r) => (r.ok ? "" : "✗ ") + r.s), longDetail].join("; "));
    }
    errors.push(...page.consoleErrors);
    requests.push(...page.requests);
    await page.close();

    // --- theme vs OS preference, both directions ---
    for (const scheme of ["dark", "light"]) {
      const p = await browser.newPage({ width: 1280, height: 900, colorScheme: scheme });
      await p.goto(fileUrl, { waitMs: 200 });
      await p.eval(`(() => { try { localStorage.clear(); sessionStorage.clear(); } catch (e) {} return 1; })()`);
      await p.goto(fileUrl, { waitMs: 400 });
      const states = [await p.eval(THEME)];
      const shot = (n) => path.join(screensDir, `theme-os-${scheme}-${n}.png`);
      await p.screenshot(shot(0));
      let clicked = true;
      for (let i = 1; i <= 2 && clicked; i++) {
        clicked = await p.click("#theme-toggle");
        await sleep(350);
        states.push(await p.eval(THEME));
        if (i === 1) await p.screenshot(shot(1));
      }
      metrics.screenshots.push(shot(0), shot(1));
      const isDark = (s) => s.L < 0.25;
      const isLight = (s) => s.L > 0.45;
      const labelOk = (s, dark) => { const l = (s.label ?? "").toLowerCase(); return dark ? l.includes("light") && !l.includes("dark") : l.includes("dark") && !l.includes("light"); };
      const wantDark = [scheme === "dark", scheme !== "dark", scheme === "dark"];
      const per = states.map((s, i) => ({ bg: wantDark[i] ? isDark(s) : isLight(s), label: labelOk(s, wantDark[i]) }));
      const pass = clicked && states.length === 3 && per.every((x) => x.bg && x.label);
      B(`theme-toggle-os-${scheme}`, pass, `${clicked ? "" : "#theme-toggle not clickable; "}states (load, click, click): ${states.map((s, i) => `${wantDark[i] ? "want dark" : "want light"} L=${s.L} label=${JSON.stringify(s.label)}`).join(" | ")}`);
      errors.push(...p.consoleErrors);
      requests.push(...p.requests);
      await p.close();
    }

    // --- mobile ---
    const m = await browser.newPage({ width: 390, height: 844, mobile: true, colorScheme: "light" });
    await m.goto(fileUrl, { waitMs: 500 });
    await m.click(`[data-preset="${LONG_DOC}"]`);
    await sleep(200);
    const ov = await m.eval(`({ sw: document.documentElement.scrollWidth, bw: document.body ? document.body.scrollWidth : 0, iw: window.innerWidth })`);
    const ms = path.join(screensDir, "mobile-390.png");
    await m.screenshot(ms, { fullPage: true });
    metrics.screenshots.push(ms);
    errors.push(...m.consoleErrors);
    requests.push(...m.requests);
    const ext = requests.filter((u) => !/^(file|data|blob|about):/i.test(u));
    metrics.consoleErrors = errors.length;
    B("mobile-390-clean", Math.max(ov.sw, ov.bw) <= 391 && errors.length === 0 && ext.length === 0, `scrollWidth=${ov.sw} body=${ov.bw} innerWidth=${ov.iw}; consoleErrors=${errors.length} ${errors.slice(0, 2).join(" | ")}; externalRequests=${ext.slice(0, 3).join(" ")}`);
  } catch (err) {
    notes.push(`browser session error: ${String(err?.message ?? err).slice(0, 400)}`);
  } finally {
    await browser?.close();
  }
  return ["baseline-math", "surcharge-cliffs", "theme-toggle-os-dark", "theme-toggle-os-light", "mobile-390-clean"].map(
    (id) => results.get(id) ?? check(`browser:${id}`, false, "not reached (earlier error)", "browser"),
  );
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
  if (html != null) checks.push(...(await browserChecks(pathToFileURL(file).href, screensDir, metrics, notes)));
  else checks.push(...["baseline-math", "surcharge-cliffs", "theme-toggle-os-dark", "theme-toggle-os-light", "mobile-390-clean"].map((id) => check(`browser:${id}`, false, "index.html missing", "browser")));
  const passRule = (g) => g.static?.passed === g.static?.total && g.browser?.passed === g.browser?.total && (g.browser?.total ?? 0) === 5;
  return summarize(checks, { metrics, notes, passRule });
}

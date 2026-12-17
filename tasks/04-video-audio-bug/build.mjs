// Deterministic generator for the synthetic "bug report recording":
//   starter/generated/frames/frame_000.png .. frame_069.png  (5 fps, 14 s)
//   starter/generated/audio.wav                              (16 kHz mono PCM16, 14 s)
//   starter/generated/frames.json                            (index)
// Output lives under starter/ so the runner copies it into the candidate workspace.
import { mkdir, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { launchBrowser } from "../../src/grading/browser.mjs";
import {
  BANNER_TEXT, BEEP_START_S, BEEP_TONES, DURATION_S, FPS, FRAME_COUNT, GLITCH, HEIGHT, ROWS, SAMPLE_RATE, WIDTH, frameState,
} from "./scenario.mjs";

const frameName = (i) => `frame_${String(i).padStart(3, "0")}.png`;

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeWav() {
  const n = SAMPLE_RATE * DURATION_S;
  const rand = mulberry32(0x0b0e5);
  const samples = new Float64Array(n);
  // Low-level background: filtered noise plus a faint 60 Hz hum.
  let lp = 0;
  for (let i = 0; i < n; i++) {
    lp = lp * 0.85 + (rand() * 2 - 1) * 0.15;
    samples[i] = lp * 0.03 + Math.sin((2 * Math.PI * 60 * i) / SAMPLE_RATE) * 0.004;
  }
  // Two-tone alert starting at BEEP_START_S, with 6 ms fades to avoid clicks.
  let offset = Math.round(BEEP_START_S * SAMPLE_RATE);
  for (const { hz, ms } of BEEP_TONES) {
    const len = Math.round((ms / 1000) * SAMPLE_RATE);
    const fade = Math.round(0.006 * SAMPLE_RATE);
    for (let j = 0; j < len; j++) {
      const env = Math.min(1, j / fade, (len - 1 - j) / fade);
      samples[offset + j] += Math.sin((2 * Math.PI * hz * j) / SAMPLE_RATE) * 0.42 * env;
    }
    offset += len;
  }
  const buf = Buffer.alloc(44 + n * 2);
  buf.write("RIFF", 0, "ascii");
  buf.writeUInt32LE(36 + n * 2, 4);
  buf.write("WAVE", 8, "ascii");
  buf.write("fmt ", 12, "ascii");
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(1, 22); // mono
  buf.writeUInt32LE(SAMPLE_RATE, 24);
  buf.writeUInt32LE(SAMPLE_RATE * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36, "ascii");
  buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) {
    buf.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(samples[i] * 32767))), 44 + i * 2);
  }
  return buf;
}

function pageHtml() {
  const rows = ROWS.map((r) => {
    const glitchCell = r.model === GLITCH.row;
    return `<tr><td class="m">${r.model}</td><td>${r.vendor}</td><td class="n">${r.input}</td><td class="n"${glitchCell ? ' id="glitch"' : ""}>${r.output}</td><td class="n">${r.context}</td></tr>`;
  }).join("\n");
  return `<!doctype html><html><head><meta charset="utf-8"><style>
*{box-sizing:border-box} html,body{margin:0;height:100%}
body{font:15px/1.4 "Segoe UI",Arial,sans-serif;background:#f4f6fa;color:#1c2330;overflow:hidden}
body.dark{background:#11151c;color:#dde3ee}
header{height:68px;display:flex;align-items:center;justify-content:space-between;padding:0 28px;background:#fff;border-bottom:1px solid #dfe4ec}
body.dark header{background:#1a2029;border-color:#2a3240}
.brand{font-weight:700;font-size:20px;letter-spacing:.2px} .brand span{color:#3b6fe0} body.dark .brand span{color:#7aa2ff}
nav{display:flex;gap:22px;font-size:14px;color:#5b6678} body.dark nav{color:#8f9bb0}
#toggle{width:120px;height:34px;border-radius:17px;border:1px solid #c9d1de;background:#eef1f6;font:600 13px "Segoe UI",Arial,sans-serif;color:#344055}
body.dark #toggle{background:#2b3442;border-color:#3d4859;color:#e7ecf5}
#toggle.pressed{outline:3px solid #7aa2ff66;transform:scale(.96)}
main{padding:26px 28px}
h1{font-size:22px;margin:0 0 4px} .sub{color:#6b778a;font-size:13px;margin-bottom:18px} body.dark .sub{color:#8592a8}
.card{background:#fff;border:1px solid #dfe4ec;border-radius:10px;overflow:hidden}
body.dark .card{background:#1a2029;border-color:#2a3240}
table{width:100%;border-collapse:collapse}
th{font-size:12px;text-transform:uppercase;letter-spacing:.6px;color:#6b778a;text-align:left;padding:12px 16px;background:#f8f9fc;border-bottom:1px solid #e3e8ef}
body.dark th{background:#1f2631;color:#8592a8;border-color:#2a3240}
td{padding:14px 16px;border-bottom:1px solid #edf0f5} body.dark td{border-color:#262d39}
tr:last-child td{border-bottom:0} .n{text-align:right;font-variant-numeric:tabular-nums} th.n{text-align:right}
.m{font-weight:600}
#glitch.bad{color:#d62828;font-weight:700}
footer{position:absolute;left:28px;bottom:18px;font-size:12px;color:#7b8699} body.dark footer{color:#7d889c}
#banner{position:absolute;top:80px;right:24px;width:330px;padding:12px 16px;border-radius:8px;background:#c62828;color:#fff;font-weight:600;font-size:14px;box-shadow:0 6px 20px #0005;display:none}
#banner small{display:block;font-weight:400;opacity:.85;margin-top:2px}
#cursor{position:absolute;width:22px;height:30px;pointer-events:none;z-index:9}
</style></head><body>
<header><div class="brand">Token<span>meter</span></div><nav><span>Rate card</span><span>Usage</span><span>Alerts</span><span>Settings</span></nav><button id="toggle">Dark mode</button></header>
<main><h1>Model rate card</h1><div class="sub">USD per 1M tokens &middot; refreshed from the partner price feed</div>
<div class="card"><table><thead><tr><th>Model</th><th>Vendor</th><th class="n">Input</th><th class="n">Output</th><th class="n">Context</th></tr></thead><tbody>
${rows}
</tbody></table></div></main>
<div id="banner">${BANNER_TEXT}<small>price sync job</small></div>
<footer>Last synced <span id="clock"></span> &middot; 5 models &middot; v2.8.1</footer>
<svg id="cursor" viewBox="0 0 22 30"><path d="M2 2 L2 24 L8 18 L12 28 L16 26 L12 17 L20 17 Z" fill="#fff" stroke="#000" stroke-width="1.6" stroke-linejoin="round"/></svg>
<script>
const ORIGINAL = ${JSON.stringify(GLITCH.from)}, WRONG = ${JSON.stringify(GLITCH.to)};
window.render = (s) => {
  document.body.classList.toggle("dark", s.dark);
  document.getElementById("toggle").textContent = s.dark ? "Light mode" : "Dark mode";
  document.getElementById("toggle").classList.toggle("pressed", s.pressed);
  document.getElementById("banner").style.display = s.banner ? "block" : "none";
  const g = document.getElementById("glitch");
  g.textContent = s.glitchPrice ? WRONG : ORIGINAL;
  g.classList.toggle("bad", s.glitchPrice);
  document.getElementById("clock").textContent = s.clock;
  const c = document.getElementById("cursor");
  c.style.left = s.cursor.x + "px"; c.style.top = s.cursor.y + "px";
  return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true))));
};
</script></body></html>`;
}

export default async function build({ taskDir, force = false }) {
  const out = path.join(taskDir, "starter", "generated");
  const framesDir = path.join(out, "frames");
  const done = ["frames.json", "audio.wav", path.join("frames", frameName(FRAME_COUNT - 1))].every((f) => existsSync(path.join(out, f)));
  if (done && !force) return;
  await rm(out, { recursive: true, force: true });
  await mkdir(framesDir, { recursive: true });

  await writeFile(path.join(out, "audio.wav"), makeWav());

  const browser = await launchBrowser();
  try {
    const page = await browser.newPage({ width: WIDTH, height: HEIGHT });
    await page.setContent(pageHtml(), { waitMs: 300 });
    for (let i = 0; i < FRAME_COUNT; i++) {
      await page.eval(`render(${JSON.stringify(frameState(i))})`);
      await page.screenshot(path.join(framesDir, frameName(i)));
    }
  } finally {
    await browser.close();
  }

  const index = {
    description: "Screen recording of a bug report, exported as still frames plus a separate audio track.",
    fps: FPS,
    count: FRAME_COUNT,
    duration_s: DURATION_S,
    width: WIDTH,
    height: HEIGHT,
    frames: "frames/frame_NNN.png (NNN = 000..069); frame N is captured at t = N / fps seconds",
    audio: { file: "audio.wav", format: "PCM 16-bit little-endian, mono", sample_rate_hz: SAMPLE_RATE, duration_s: DURATION_S },
  };
  await writeFile(path.join(out, "frames.json"), JSON.stringify(index, null, 2) + "\n");
}

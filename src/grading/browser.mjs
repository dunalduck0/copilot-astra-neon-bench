// Zero-dependency headless Chrome/Edge driver over the DevTools protocol,
// using Node's built-in WebSocket. Used by browser graders and fixture builders.
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { existsSync } from "node:fs";

const CANDIDATES = {
  win32: [
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
  ],
  darwin: [
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
  ],
  linux: ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser", "/usr/bin/microsoft-edge"],
};

export function findBrowser() {
  if (process.env.CHROME_PATH && existsSync(process.env.CHROME_PATH)) return process.env.CHROME_PATH;
  return (CANDIDATES[process.platform] ?? []).find((p) => existsSync(p)) ?? null;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function launchBrowser({ timeoutMs = 20_000 } = {}) {
  const exe = findBrowser();
  if (!exe) throw new Error("No Chrome/Edge found (set CHROME_PATH)");
  const userDataDir = await mkdtemp(path.join(os.tmpdir(), "cab-browser-"));
  const proc = spawn(
    exe,
    [
      "--headless=new",
      "--remote-debugging-port=0",
      `--user-data-dir=${userDataDir}`,
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-extensions",
      "--disable-background-networking",
      "--disable-sync",
      "--autoplay-policy=no-user-gesture-required",
      "--mute-audio",
      "--hide-scrollbars",
      "about:blank",
    ],
    { stdio: "ignore", windowsHide: true },
  );
  const portFile = path.join(userDataDir, "DevToolsActivePort");
  const deadline = Date.now() + timeoutMs;
  let wsPath;
  let port;
  while (Date.now() < deadline) {
    try {
      const [p, w] = (await readFile(portFile, "utf8")).split(/\r?\n/);
      if (p && w) { port = p; wsPath = w; break; }
    } catch { /* not yet */ }
    await sleep(100);
  }
  if (!wsPath) {
    proc.kill();
    throw new Error("Browser did not expose DevTools port");
  }
  const conn = await Connection.open(`ws://127.0.0.1:${port}${wsPath}`);
  return new Browser(proc, conn, userDataDir);
}

class Connection {
  static open(url) {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(url);
      const c = new Connection(ws);
      ws.addEventListener("open", () => resolve(c));
      ws.addEventListener("error", (e) => reject(new Error(`CDP websocket error: ${e.message ?? e.type}`)));
    });
  }
  constructor(ws) {
    this.ws = ws;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Set();
    ws.addEventListener("message", (ev) => {
      const msg = JSON.parse(typeof ev.data === "string" ? ev.data : Buffer.from(ev.data).toString());
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(`${msg.error.message} ${msg.error.data ?? ""}`));
        else resolve(msg.result);
      } else if (msg.method) {
        for (const l of this.listeners) l(msg);
      }
    });
  }
  send(method, params = {}, sessionId) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
    });
  }
  close() { try { this.ws.close(); } catch { /* ignore */ } }
}

class Browser {
  constructor(proc, conn, userDataDir) {
    this.proc = proc;
    this.conn = conn;
    this.userDataDir = userDataDir;
  }

  async newPage({ width = 1280, height = 800, mobile = false, colorScheme } = {}) {
    const { targetId } = await this.conn.send("Target.createTarget", { url: "about:blank" });
    const { sessionId } = await this.conn.send("Target.attachToTarget", { targetId, flatten: true });
    const page = new Page(this.conn, sessionId, targetId);
    await page.init({ width, height, mobile, colorScheme });
    return page;
  }

  async close() {
    this.conn.close();
    try { this.proc.kill(); } catch { /* ignore */ }
    await sleep(300);
    await rm(this.userDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {});
  }
}

class Page {
  constructor(conn, sessionId, targetId) {
    this.conn = conn;
    this.sessionId = sessionId;
    this.targetId = targetId;
    this.consoleErrors = [];
    this.requests = [];
    conn.listeners.add((msg) => {
      if (msg.sessionId !== sessionId) return;
      if (msg.method === "Runtime.exceptionThrown") {
        this.consoleErrors.push(msg.params.exceptionDetails?.exception?.description ?? msg.params.exceptionDetails?.text);
      } else if (msg.method === "Runtime.consoleAPICalled" && msg.params.type === "error") {
        this.consoleErrors.push(msg.params.args.map((a) => a.value ?? a.description).join(" "));
      } else if (msg.method === "Log.entryAdded" && msg.params.entry.level === "error") {
        this.consoleErrors.push(msg.params.entry.text);
      } else if (msg.method === "Network.requestWillBeSent") {
        this.requests.push(msg.params.request.url);
      }
    });
  }

  send(method, params) { return this.conn.send(method, params, this.sessionId); }

  async init({ width, height, mobile, colorScheme }) {
    await this.send("Page.enable");
    await this.send("Runtime.enable");
    await this.send("Log.enable");
    await this.send("Network.enable");
    await this.setViewport(width, height, mobile);
    if (colorScheme) await this.setColorScheme(colorScheme);
  }

  async setViewport(width, height, mobile = false) {
    await this.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile });
  }

  async setColorScheme(value) {
    await this.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value }] });
  }

  async goto(url, { waitMs = 400, timeoutMs = 15_000 } = {}) {
    const loaded = new Promise((resolve) => {
      const l = (msg) => {
        if (msg.sessionId === this.sessionId && msg.method === "Page.loadEventFired") {
          this.conn.listeners.delete(l);
          resolve();
        }
      };
      this.conn.listeners.add(l);
      setTimeout(resolve, timeoutMs);
    });
    await this.send("Page.navigate", { url });
    await loaded;
    await sleep(waitMs);
  }

  async setContent(html, opts) {
    const file = path.join(os.tmpdir(), `cab-page-${process.pid}-${Date.now()}.html`);
    await writeFile(file, html);
    await this.goto(`file:///${file.replace(/\\/g, "/")}`, opts);
    await rm(file, { force: true });
  }

  /** Evaluate an expression in the page; returns its JSON value. */
  async eval(expression, { awaitPromise = true } = {}) {
    const res = await this.send("Runtime.evaluate", { expression, awaitPromise, returnByValue: true, userGesture: true });
    if (res.exceptionDetails) {
      throw new Error(res.exceptionDetails.exception?.description ?? res.exceptionDetails.text);
    }
    return res.result.value;
  }

  async press(key, { code, keyCode } = {}) {
    const k = key === " " ? { key: " ", code: "Space", windowsVirtualKeyCode: 32, text: " " } : { key, code: code ?? key, windowsVirtualKeyCode: keyCode };
    await this.send("Input.dispatchKeyEvent", { type: "keyDown", ...k });
    await this.send("Input.dispatchKeyEvent", { type: "keyUp", ...k });
  }

  async clickAt(x, y) {
    for (const type of ["mousePressed", "mouseReleased"]) {
      await this.send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
    }
  }

  /** Real mouse click at the centre of the first element matching selector. */
  async click(selector) {
    const box = await this.eval(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return null; el.scrollIntoView({block:'center'}); const r = el.getBoundingClientRect(); return {x: r.x + r.width/2, y: r.y + r.height/2}; })()`);
    if (!box) return false;
    await this.clickAt(box.x, box.y);
    return true;
  }

  async screenshot(file, { fullPage = false } = {}) {
    const params = { format: "png", captureBeyondViewport: fullPage };
    const { data } = await this.send("Page.captureScreenshot", params);
    if (file) await writeFile(file, Buffer.from(data, "base64"));
    return Buffer.from(data, "base64");
  }

  async close() {
    await this.conn.send("Target.closeTarget", { targetId: this.targetId }).catch(() => {});
  }
}

export const browserAvailable = () => findBrowser() != null;

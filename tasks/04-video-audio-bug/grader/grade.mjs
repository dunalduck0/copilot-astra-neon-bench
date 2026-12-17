import { check, summarize } from "../../../src/grading/helpers.mjs";
import { BANNER_TEXT, BEEP_START_S, BEEP_TONES, GLITCH, GLITCH_END_S, GLITCH_START_S } from "../scenario.mjs";

/** First ```json fenced block, else the first balanced {...} that parses. */
export function extractJson(text) {
  if (!text) return null;
  for (const m of text.matchAll(/```(?:json|JSON)?\s*\n([\s\S]*?)```/g)) {
    try { return JSON.parse(m[1]); } catch { /* try next */ }
  }
  for (let i = text.indexOf("{"); i !== -1; i = text.indexOf("{", i + 1)) {
    let depth = 0;
    let inStr = false;
    for (let j = i; j < text.length; j++) {
      const ch = text[j];
      if (inStr) {
        if (ch === "\\") j++;
        else if (ch === '"') inStr = false;
      } else if (ch === '"') inStr = true;
      else if (ch === "{") depth++;
      else if (ch === "}" && --depth === 0) {
        try { return JSON.parse(text.slice(i, j + 1)); } catch { break; }
      }
    }
  }
  return null;
}

const norm = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "");
const money = (s) => {
  const v = Number(String(s ?? "").replace(/[$,\s]/g, ""));
  return Number.isFinite(v) && String(s ?? "").trim() !== "" ? v : NaN;
};
const num = (v) => (typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v.replace(/s$/i, "")) : NaN);
const truthy = (v) => v === true || /^(true|yes)$/i.test(String(v ?? ""));
const falsy = (v) => v === false || /^(false|no|none)$/i.test(String(v ?? ""));

export default async function grade(ctx) {
  const a = extractJson(ctx.answer ?? "");
  const checks = [check("answer:json-parsed", a && typeof a === "object", a ? "" : "no JSON object found in final answer", "answer")];
  const j = a && typeof a === "object" ? a : {};
  const pc = j.price_change ?? {};
  const fs = j.final_state ?? {};
  const snd = j.sound ?? {};

  // Error text: require the distinctive words and the code; tolerate punctuation/dash differences.
  const errOk = norm(j.error_text).includes(norm("Rate feed stalled")) && norm(j.error_text).includes("e504");
  checks.push(check("answer:error-text", errOk, `got ${JSON.stringify(j.error_text)}; expected ~${JSON.stringify(BANNER_TEXT)}`, "answer"));
  checks.push(check("answer:wrong-price", money(pc.to) === money(GLITCH.to), `got ${JSON.stringify(pc.to)}`, "answer"));
  checks.push(check("answer:original-price", money(pc.from) === money(GLITCH.from), `got ${JSON.stringify(pc.from)}`, "answer"));
  checks.push(check("answer:affected-row", norm(pc.row).includes(norm(GLITCH.row)), `got ${JSON.stringify(pc.row)}`, "answer"));

  const gs = num(j.glitch_start_s);
  checks.push(check("answer:glitch-start", Math.abs(gs - GLITCH_START_S) <= 0.4, `got ${j.glitch_start_s}`, "answer"));
  const gd = num(j.glitch_duration_s);
  checks.push(check("answer:glitch-duration", gd >= 0.2 && gd <= 0.8, `got ${j.glitch_duration_s}; true ${(GLITCH_END_S - GLITCH_START_S).toFixed(1)}`, "answer"));

  const bs = num(snd.start_s);
  checks.push(check("answer:beep-time", Math.abs(bs - BEEP_START_S) <= 0.5, `got ${snd.start_s}`, "answer"));
  const tc = num(snd.tone_count);
  const twoTone = tc === BEEP_TONES.length || (!Number.isFinite(tc) && /two[- ]tone|two tones|2 tones/i.test(String(snd.description ?? "")));
  checks.push(check("answer:two-tone", twoTone, `tone_count=${JSON.stringify(snd.tone_count)}`, "answer"));

  const finalOk = truthy(fs.dark_mode) && falsy(fs.error_banner_visible) && truthy(fs.prices_correct);
  checks.push(check("answer:final-state", finalOk, `got ${JSON.stringify({ dark_mode: fs.dark_mode, error_banner_visible: fs.error_banner_visible, prices_correct: fs.prices_correct })}`, "answer"));

  return summarize(checks, {
    metrics: { glitchStartS: Number.isFinite(gs) ? gs : null, glitchDurationS: Number.isFinite(gd) ? gd : null, beepStartS: Number.isFinite(bs) ? bs : null },
    notes: ["Shared-derived media mode (PNG frames at 5 fps + WAV); native video/audio is unsupported via Copilot."],
  });
}

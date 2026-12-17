import { stat } from "node:fs/promises";
import path from "node:path";
import { check, summarize } from "../../../src/grading/helpers.mjs";
import { ANSWERS } from "../facts.mjs";

/** First parseable ```json fence, else the first balanced {...} that parses. */
function extractJson(text) {
  if (!text) return null;
  for (const m of text.matchAll(/```(?:json|JSON)?\s*\n([\s\S]*?)```/g)) {
    try { return JSON.parse(m[1]); } catch { /* next */ }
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

const normStr = (v) => String(v).trim().toLowerCase().replace(/\s+/g, " ");

function matches(expected, got) {
  if (expected === null) return got === null || (typeof got === "string" && normStr(got) === "null");
  if (got === null || got === undefined) return false;
  if (typeof expected === "number") {
    const n = typeof got === "number" ? got : typeof got === "string" && /^\s*-?\d+(\.\d+)?\s*$/.test(got) ? Number(got) : NaN;
    return n === expected;
  }
  return typeof got === "string" && normStr(got) === normStr(expected);
}

export default async function grade(ctx) {
  const parsed = extractJson(ctx.answer ?? "");
  const answers = parsed && typeof parsed === "object" ? (parsed.answers ?? parsed) : {};
  const checks = Object.entries(ANSWERS).map(([q, expected]) => {
    const has = Object.prototype.hasOwnProperty.call(answers, q);
    const got = has ? answers[q] : undefined;
    return check(`answer:${q}`, has && matches(expected, got), `expected ${JSON.stringify(expected)}, got ${has ? JSON.stringify(got) : "(missing)"}`, "answer");
  });
  let corpusBytes = null;
  try { corpusBytes = (await stat(path.join(ctx.taskDir, "generated", "corpus.md"))).size; } catch { /* not built */ }
  return summarize(checks, {
    metrics: { corpusBytes, corpusTokensEst: corpusBytes ? Math.round(corpusBytes / 4) : null, jsonParsed: Boolean(parsed) },
    notes: parsed ? [] : ["no JSON object found in answer"],
  });
}

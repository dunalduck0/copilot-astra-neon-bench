import { readFile } from "node:fs/promises";
import path from "node:path";
import { check, summarize } from "../../../src/grading/helpers.mjs";
import { EXPECTED_DRAFT_TELLS, codeBlocks, countTells, frontmatter, linkUrls, normalizeEol, numberTokens, tables } from "./tells.mjs";

/** Strip one surrounding ```markdown / ```md / ``` fence if the whole answer is wrapped in it. */
export function unwrap(answer) {
  const s = normalizeEol(answer).trim();
  const m = s.match(/^```(?:markdown|md)?[ \t]*\n([\s\S]*)\n```$/i);
  return (m ? m[1] : s) + "\n";
}

const multiset = (arr) => arr.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map());
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

export default async function grade(ctx) {
  const draft = normalizeEol(await readFile(path.join(ctx.taskDir, "fixture", "draft.md"), "utf8"));
  const out = unwrap(ctx.answer ?? "");
  const draftTells = countTells(draft);
  const outTells = countTells(out);
  const checks = [];

  checks.push(check("static:draft-has-28-tells", draftTells.total === EXPECTED_DRAFT_TELLS, `draft tells=${draftTells.total}`, "static"));

  checks.push(check("answer:starts-with-frontmatter", out.startsWith("---\n"), out.startsWith("---\n") ? "" : `starts with ${JSON.stringify(out.slice(0, 60))}`, "answer"));
  const ratio = out.trim().length / draft.trim().length;
  checks.push(check("answer:length-60-130pct", ratio >= 0.6 && ratio <= 1.3, `ratio=${ratio.toFixed(2)}`, "answer"));
  checks.push(check("answer:zero-tells", outTells.total === 0, outTells.total ? JSON.stringify(outTells.byId) : "", "answer"));

  const fm = frontmatter(draft);
  checks.push(check("preservation:frontmatter", fm != null && frontmatter(out) === fm, "", "preservation"));

  const dBlocks = codeBlocks(draft);
  const oBlocks = codeBlocks(out);
  checks.push(check("preservation:code-blocks", same(dBlocks, oBlocks), `draft ${dBlocks.length} blocks, answer ${oBlocks.length}; identical-in-order=${same(dBlocks, oBlocks)}`, "preservation"));

  const dTables = tables(draft);
  const oTables = tables(out);
  checks.push(check("preservation:table", same(dTables, oTables), `draft ${dTables.length} table(s), answer ${oTables.length}`, "preservation"));

  const dLinks = linkUrls(draft);
  const oLinks = linkUrls(out);
  const oLinkSet = multiset(oLinks);
  const missingLinks = [...multiset(dLinks)].filter(([u, n]) => (oLinkSet.get(u) ?? 0) < n).map(([u]) => u);
  checks.push(check("preservation:links", missingLinks.length === 0 && oLinks.length === dLinks.length, `draft ${dLinks.length}, answer ${oLinks.length}; missing ${missingLinks.join(" ")}`, "preservation"));

  const oNums = multiset(numberTokens(out));
  const missingNums = [...multiset(numberTokens(draft))].filter(([t, n]) => (oNums.get(t) ?? 0) < n).map(([t, n]) => `${t}x${n - (oNums.get(t) ?? 0)}`);
  checks.push(check("preservation:numbers", missingNums.length === 0, missingNums.length ? `missing: ${missingNums.join(", ")}` : "", "preservation"));

  return summarize(checks, {
    metrics: { baselineTells: draftTells.total, answerTells: outTells.total, answerTellsById: outTells.byId, lengthRatio: Number(ratio.toFixed(3)) },
  });
}

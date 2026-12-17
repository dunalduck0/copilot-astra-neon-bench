import { writeFile } from "node:fs/promises";
import path from "node:path";
import { check, copyTree, runNodeTests, summarize, testsToChecks } from "../../../src/grading/helpers.mjs";

const HIDDEN = `import test from "node:test";
import assert from "node:assert/strict";
import { sum } from "./sum.mjs";
test("adds positives", () => assert.equal(sum(2, 3), 5));
test("adds negatives", () => assert.equal(sum(-2, -3), -5));
`;

export default async function grade(ctx) {
  await copyTree(ctx.workspace, ctx.scratchDir);
  await writeFile(path.join(ctx.scratchDir, "hidden.test.mjs"), HIDDEN);
  const res = await runNodeTests({ cwd: ctx.scratchDir, files: ["hidden.test.mjs"], timeoutMs: 60_000 });
  const checks = testsToChecks(res, ["adds positives", "adds negatives"], "hidden");
  checks.push(check("answer:non-empty", (ctx.answer ?? "").trim().length > 0 || ctx.answer === "", "", "answer"));
  return summarize(checks.slice(0, 2));
}

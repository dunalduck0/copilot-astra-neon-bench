// One candidate session: fresh Copilot runtime with an isolated COPILOT_HOME,
// explicit model + effort, tool isolation, usage metering and budget/timeout abort.
import { CopilotClient } from "@github/copilot-sdk";
import { createWriteStream } from "node:fs";
import { mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { UsageMeter } from "./usage.mjs";
import { makePermissionHandler, toolConfig } from "./permissions.mjs";

// Event types worth keeping in the private transcript (content stays in runs/, which is gitignored).
const KEEP_EVENTS = new Set([
  "session.start", "session.error", "session.model_change", "user.message", "assistant.message",
  "assistant.usage", "tool.execution_start", "tool.execution_complete", "permission.requested",
  "session.idle", "abort", "assistant.turn_start", "assistant.turn_end", "subagent.started",
]);

function scrub(event) {
  const e = { type: event.type, ts: event.timestamp };
  const d = event.data ?? {};
  switch (event.type) {
    case "assistant.usage":
      e.data = { model: d.model, reasoningEffort: d.reasoningEffort, inputTokens: d.inputTokens, outputTokens: d.outputTokens, reasoningTokens: d.reasoningTokens, cacheReadTokens: d.cacheReadTokens, cacheWriteTokens: d.cacheWriteTokens, nanoAiu: d.copilotUsage?.totalNanoAiu, aiCreditsStatus: d.aiCreditsStatus, durationMs: d.duration, isByok: d.isByok, isAuto: d.isAuto, provider: d.provider?.kind };
      break;
    case "tool.execution_start":
      e.data = { toolName: d.toolName, toolCallId: d.toolCallId, arguments: truncate(d.arguments) };
      break;
    case "tool.execution_complete":
      e.data = { toolCallId: d.toolCallId, success: d.success, result: truncate(d.result?.content ?? d.result) };
      break;
    case "assistant.message":
      e.data = { content: d.content, toolRequests: (d.toolRequests ?? []).map((t) => t.name), parentToolCallId: d.parentToolCallId };
      break;
    case "user.message":
      e.data = { contentChars: (d.content ?? "").length };
      break;
    case "session.start":
      e.data = { selectedModel: d.selectedModel, reasoningEffort: d.reasoningEffort, copilotVersion: d.copilotVersion };
      break;
    default:
      e.data = truncate(d);
  }
  return e;
}

function truncate(v, n = 4000) {
  if (v == null) return v;
  const s = typeof v === "string" ? v : JSON.stringify(v);
  return s.length > n ? s.slice(0, n) + `…[+${s.length - n}]` : typeof v === "string" ? v : JSON.parse(s);
}

export async function runSession({
  model, effort, prompt, workspace, toolsMode, timeoutMs, maxCredits, env, homeDir, transcriptFile, forbiddenRoots = [], log = () => {},
}) {
  await rm(homeDir, { recursive: true, force: true });
  await mkdir(homeDir, { recursive: true });
  const meter = new UsageMeter();
  const transcript = transcriptFile ? createWriteStream(transcriptFile) : null;
  const toolCounts = {};
  let finalAnswer = "";
  let runtimeVersion = null;
  let status = "ok";
  let error = null;
  let sessionEffort = null;

  const sessionTmp = path.join(homeDir, "session-state");
  const perms = makePermissionHandler({ workspace, allowedRoots: [sessionTmp], forbiddenRoots, log });
  const client = new CopilotClient({ logLevel: "error", env, baseDirectory: homeDir, workingDirectory: workspace });
  const started = { at: 0 };
  let wallMs = null;
  let metrics = null;
  try {
    await client.start();
    const session = await client.createSession({
      model,
      reasoningEffort: effort,
      workingDirectory: workspace,
      enableSessionStore: false,
      enableConfigDiscovery: false,
      onPermissionRequest: perms.handler,
      ...toolConfig(toolsMode),
    });
    const done = new Promise((resolve) => {
      session.on((event) => {
        if (KEEP_EVENTS.has(event.type) && transcript) transcript.write(JSON.stringify(scrub(event)) + "\n");
        const d = event.data ?? {};
        if (event.type === "session.start") {
          runtimeVersion = d.copilotVersion ?? runtimeVersion;
          sessionEffort = d.reasoningEffort ?? sessionEffort;
        } else if (event.type === "assistant.usage") {
          meter.add(d);
          if (maxCredits != null && meter.aiCredits > maxCredits && status === "ok") {
            status = "budget-exceeded";
            log(`budget exceeded (${meter.aiCredits.toFixed(1)} > ${maxCredits} AI credits); aborting`);
            session.abort().catch(() => {});
          }
        } else if (event.type === "tool.execution_start") {
          toolCounts[d.toolName] = (toolCounts[d.toolName] ?? 0) + 1;
        } else if (event.type === "assistant.message" && !d.parentToolCallId && (d.content ?? "").trim()) {
          finalAnswer = d.content;
        } else if (event.type === "session.error") {
          error = d.message ?? JSON.stringify(d).slice(0, 500);
        } else if (event.type === "session.idle") {
          resolve("idle");
        }
      });
    });
    let timerHandle;
    const timer = new Promise((resolve) => { timerHandle = setTimeout(() => resolve("timeout"), timeoutMs); });
    started.at = Date.now();
    await session.send({ prompt });
    const outcome = await Promise.race([done, timer]);
    clearTimeout(timerHandle);
    wallMs = Date.now() - started.at;
    if (outcome === "timeout") {
      status = "timeout";
      await session.abort().catch(() => {});
      await Promise.race([done, new Promise((r) => setTimeout(r, 15_000).unref())]);
    }
    if (error && status === "ok") status = "error";
    metrics = await session.rpc.usage.getMetrics().catch(() => null);
    await session.disconnect().catch(() => {});
  } catch (err) {
    status = "error";
    error = String(err?.message ?? err);
    if (started.at && wallMs == null) wallMs = Date.now() - started.at;
  } finally {
    await client.stop().catch(() => client.forceStop().catch(() => {}));
    transcript?.end();
    await rm(homeDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }).catch(() => {});
  }

  return {
    status,
    error,
    wallMs,
    runtimeVersion,
    sessionEffort,
    answer: finalAnswer,
    toolCounts,
    toolCalls: Object.values(toolCounts).reduce((a, b) => a + b, 0),
    permissionDecisions: perms.decisions,
    meter,
    copilotMetrics: metrics
      ? {
          premiumRequestCost: metrics.totalPremiumRequestCost ?? null,
          userRequests: metrics.totalUserRequests ?? null,
          nanoAiu: metrics.totalNanoAiu ?? null,
          aiCreditsStatus: metrics.aiCreditsStatus ?? null,
          apiDurationMs: metrics.totalApiDurationMs ?? null,
          codeChanges: metrics.codeChanges ? { linesAdded: metrics.codeChanges.linesAdded, linesRemoved: metrics.codeChanges.linesRemoved, filesModifiedCount: metrics.codeChanges.filesModifiedCount } : null,
        }
      : null,
  };
}

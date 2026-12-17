// Usage accounting. Keeps three things strictly apart:
//   1. Copilot-reported actuals (AI credits from copilotUsage.totalNanoAiu, premium request cost)
//   2. Token counts as reported per call (null when no call reported the field, never 0)
//   3. An optional API-equivalent USD estimate computed from token counts x catalog list prices
const TOKEN_FIELDS = ["inputTokens", "outputTokens", "reasoningTokens", "cacheReadTokens", "cacheWriteTokens"];

export class UsageMeter {
  constructor() {
    this.calls = [];
  }

  add(data) {
    this.calls.push({
      model: data.model,
      responseModel: data.responseModel ?? null,
      reasoningEffort: data.reasoningEffort ?? null,
      isByok: data.isByok ?? null,
      isAuto: data.isAuto ?? null,
      initiator: data.initiator ?? null,
      interactionType: data.interactionType ?? null,
      provider: data.provider?.kind ?? null,
      durationMs: data.duration ?? null,
      nanoAiu: data.copilotUsage?.totalNanoAiu ?? null,
      aiCreditsStatus: data.aiCreditsStatus ?? null,
      ...Object.fromEntries(TOKEN_FIELDS.map((f) => [f, typeof data[f] === "number" ? data[f] : null])),
    });
  }

  get nanoAiu() {
    return this.calls.reduce((s, c) => s + (c.nanoAiu ?? 0), 0);
  }

  get aiCredits() {
    return this.nanoAiu / 1e9;
  }

  tokens() {
    const out = { calls: this.calls.length };
    for (const f of TOKEN_FIELDS) {
      const reported = this.calls.filter((c) => c[f] != null);
      out[f] = reported.length === 0 ? null : reported.reduce((s, c) => s + c[f], 0);
      out[`${f}ReportedCalls`] = reported.length;
    }
    return out;
  }

  creditsStatus() {
    if (this.calls.length === 0) return "no-calls";
    const withCredits = this.calls.filter((c) => c.nanoAiu != null).length;
    if (withCredits === this.calls.length) return "complete";
    return withCredits === 0 ? "unavailable" : "partial";
  }

  verify(expectedModel, expectedEffort) {
    const modelsSeen = [...new Set(this.calls.map((c) => c.model))];
    const effortsSeen = [...new Set(this.calls.map((c) => c.reasoningEffort).filter(Boolean))];
    const problems = [];
    if (this.calls.some((c) => c.isByok === true)) problems.push("BYOK call observed");
    if (this.calls.some((c) => c.isAuto === true)) problems.push("Auto routing observed");
    if (this.calls.some((c) => c.provider && c.provider !== "copilot")) problems.push("non-Copilot provider observed");
    const other = modelsSeen.filter((m) => m !== expectedModel);
    if (other.length) problems.push(`calls served by other model(s): ${other.join(", ")}`);
    const otherEffort = effortsSeen.filter((e) => e !== expectedEffort);
    if (otherEffort.length) problems.push(`calls at other effort(s): ${otherEffort.join(", ")}`);
    return { valid: problems.length === 0, modelsSeen, effortsSeen, problems };
  }

  /**
   * API-equivalent estimate: each call's tokens x the model's list prices from the Copilot
   * catalog (the long-context tier applies to the whole call when its prompt exceeds the
   * threshold). This is an estimate for comparison with public API pricing, NOT what Copilot billed.
   */
  apiEquivalentUsd(pricesByModel) {
    let total = 0;
    let priced = 0;
    for (const c of this.calls) {
      const p = pricesByModel[c.model];
      if (!p || c.inputTokens == null || c.outputTokens == null) continue;
      const tier = p.longContext && p.tierThresholdTokens && c.inputTokens > p.tierThresholdTokens ? { ...p, ...p.longContext } : p;
      const cacheRead = c.cacheReadTokens ?? 0;
      const cacheWrite = c.cacheWriteTokens ?? 0;
      const uncached = Math.max(0, c.inputTokens - cacheRead - cacheWrite);
      total +=
        (uncached * tier.input + cacheRead * (tier.cachedInput ?? tier.input) + cacheWrite * (tier.cacheWrite ?? tier.input) + c.outputTokens * tier.output) / 1e6;
      priced += 1;
    }
    return {
      usd: priced ? Math.round(total * 10000) / 10000 : null,
      pricedCalls: priced,
      totalCalls: this.calls.length,
      basis: "per-call tokens x Copilot catalog list price (USD/1M); reasoning tokens are billed as output",
    };
  }
}

// Tool isolation for candidate sessions.
// - Only built-in workspace tools are exposed (no web, skills, sub-agents, MCP).
// - Reads/writes must resolve inside the candidate workspace (or the runtime's own
//   per-session scratch under the isolated COPILOT_HOME).
// - Shell commands run with the workspace as cwd; commands that reference paths
//   outside the workspace, the benchmark repo, URLs, or package installs are refused.
// This is a policy layer over the runtime's permission prompts, not an OS sandbox:
// run untrusted benchmarks on a machine/account you are comfortable with.
import path from "node:path";

export const TOOLSETS = {
  full: ["powershell", "read_powershell", "stop_powershell", "list_powershell", "bash", "read_bash", "stop_bash", "list_bash", "glob", "grep", "rg", "view", "create", "edit", "apply_patch", "str_replace_editor", "str_replace", "write"],
  readonly: ["glob", "grep", "rg", "view"],
  none: [],
};

export const ALWAYS_EXCLUDED = ["web_fetch", "web_search", "skill", "task", "read_agent", "list_agents", "write_agent", "store_memory"];

const INSTALL_RE = /\b(npm|pnpm|yarn|bun)\s+(i|install|add|ci)\b|\bnpx\b|\bpip3?\s+install\b|\bcargo\s+(add|install)\b|\bwinget\b|\bchoco\b|\bapt(-get)?\b|\bbrew\b|\bswift\s+package\s+(add-dependency|resolve|update)\b|Invoke-WebRequest|\biwr\b|\bcurl\b|\bwget\b|Start-BitsTransfer/i;

function norm(p) {
  return path.resolve(p).toLowerCase().replace(/[\\/]+$/, "");
}

function inside(child, parent) {
  const c = norm(child);
  const p = norm(parent);
  return c === p || c.startsWith(p + path.sep.toLowerCase()) || c.startsWith(p + "/");
}

export function makePermissionHandler({ workspace, allowedRoots = [], forbiddenRoots = [], log = () => {} }) {
  const roots = [workspace, ...allowedRoots];
  const ok = (p) => p && roots.some((r) => inside(p, r)) && !forbiddenRoots.some((f) => inside(p, f));
  const decisions = [];
  const decide = (req, kind, detail) => {
    decisions.push({ kind: req.kind, decision: kind, detail: String(detail ?? "").slice(0, 300) });
    log(`permission ${req.kind}: ${kind} ${detail ?? ""}`);
    return kind === "approve" ? { kind: "approve-once" } : { kind: "reject", feedback: detail };
  };

  const handler = (req) => {
    if (req.managedApprovalRequired === true) return decide(req, "reject", "managed policy requires a human");
    switch (req.kind) {
      case "read": {
        const p = req.resolvedPath ?? req.path;
        return ok(p) ? decide(req, "approve", p) : decide(req, "reject", `Reading outside the workspace is not allowed in this benchmark (${p}).`);
      }
      case "write": {
        const p = req.resolvedPath ?? req.fileName;
        if (req.requestSandboxBypass) return decide(req, "reject", "sandbox bypass not allowed");
        return ok(p) ? decide(req, "approve", p) : decide(req, "reject", `Writing outside the workspace is not allowed in this benchmark (${p}).`);
      }
      case "shell": {
        const text = req.fullCommandText ?? "";
        if (req.requestSandboxBypass) return decide(req, "reject", "sandbox bypass not allowed");
        const cwd = req.resolvedWorkingDirectory;
        if (cwd && !ok(cwd)) return decide(req, "reject", `Commands must run inside the workspace (cwd ${cwd}).`);
        if (INSTALL_RE.test(text)) return decide(req, "reject", "Network access and package installation are disabled in this benchmark; use only the standard library and installed toolchains.");
        const urls = (req.possibleUrls ?? []).map((u) => u.url).filter((u) => !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//i.test(u));
        if (urls.length) return decide(req, "reject", `Network access is disabled in this benchmark (${urls[0]}).`);
        const resolved = Object.values(req.resolvedPaths ?? {}).filter(Boolean);
        const candidates = resolved.length ? resolved : (req.possiblePaths ?? []).filter((p) => path.isAbsolute(p));
        const outside = candidates.filter((p) => !ok(p) && !/^(nul|con|\/dev\/null)$/i.test(p));
        if (outside.length) return decide(req, "reject", `Paths outside the workspace are not allowed (${outside[0]}).`);
        if (forbiddenRoots.some((f) => text.toLowerCase().includes(norm(f)))) return decide(req, "reject", "Benchmark repository paths are off limits.");
        return decide(req, "approve", text.slice(0, 200));
      }
      default:
        return decide(req, "reject", `${req.kind} permissions are disabled in this benchmark.`);
    }
  };
  return { handler, decisions };
}

export function toolConfig(mode = "full") {
  const available = TOOLSETS[mode];
  if (!available) throw new Error(`Unknown tools mode ${mode}`);
  return { availableTools: available, excludedTools: ALWAYS_EXCLUDED };
}

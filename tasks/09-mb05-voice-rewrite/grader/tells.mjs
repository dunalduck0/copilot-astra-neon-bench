// Original "AI-writing tell" rule list for the voice-rewrite task. Each rule is a
// regex; every match counts as one tell. Only prose is checked: frontmatter,
// fenced code blocks, inline code and link URLs are stripped first because the
// task requires those to be preserved byte-for-byte.
export const TELLS = [
  { id: "delve", label: '"delve" / "delving"', re: /\bdelv(?:e|es|ed|ing)\b/gi },
  { id: "todays-world", label: `"in today's fast-paced / ever-changing world"`, re: /\bin today['’]s (?:fast-paced|ever-changing|rapidly evolving|digital) (?:world|landscape)\b/gi },
  { id: "worth-noting", label: `"it's worth noting (that)"`, re: /\bit(?:['’]s| is) worth noting\b/gi },
  { id: "game-changer", label: '"game-changer" / "game-changing"', re: /\bgame[- ]?chang(?:er|ers|ing)\b/gi },
  { id: "seamless", label: '"seamless" / "seamlessly"', re: /\bseamless(?:ly)?\b/gi },
  { id: "leverage", label: '"leverage" (any form)', re: /\bleverag(?:e|es|ed|ing)\b/gi },
  { id: "robust", label: '"robust"', re: /\brobust(?:ness)?\b/gi },
  { id: "unlock-potential", label: '"unlock the (full) power/potential"', re: /\bunlock(?:s|ed|ing)? the (?:full )?(?:power|potential)\b/gi },
  { id: "in-conclusion", label: '"In conclusion"', re: /\bin conclusion\b/gi },
  { id: "moreover", label: '"Moreover"', re: /\bmoreover\b/gi },
  { id: "furthermore", label: '"Furthermore"', re: /\bfurthermore\b/gi },
  { id: "navigate-complexities", label: '"navigate the complexities"', re: /\bnavigat(?:e|es|ed|ing) the complexit(?:y|ies)\b/gi },
  { id: "lets-dive", label: `"Let's dive in"`, re: /\blet['’]s dive\b/gi },
  { id: "testament", label: '"a testament to"', re: /\ba testament to\b/gi },
  { id: "ever-evolving", label: '"ever-evolving"', re: /\bever[- ]evolving\b/gi },
  { id: "harness-power", label: '"harness the power"', re: /\bharness(?:es|ed|ing)? the power\b/gi },
  { id: "end-of-day", label: '"at the end of the day"', re: /\bat the end of the day\b/gi },
  { id: "crucial-role", label: '"plays a crucial/pivotal/vital/key role"', re: /\bplay(?:s|ed|ing)? a (?:crucial|pivotal|vital|key) role\b/gi },
  { id: "realm", label: '"in the realm of"', re: /\bin the realm of\b/gi },
  { id: "cutting-edge", label: '"cutting-edge"', re: /\bcutting[- ]edge\b/gi },
  { id: "tapestry", label: '"tapestry"', re: /\btapestr(?:y|ies)\b/gi },
  { id: "emoji-bullet", label: "emoji used as a bullet or line opener", re: /^[ \t]*(?:[-*+][ \t]+)?\p{Extended_Pictographic}/gmu },
];

export const EXPECTED_DRAFT_TELLS = 28;

const FRONTMATTER = /^---\n[\s\S]*?\n---\n/;
const FENCE = /^```[^\n]*\n[\s\S]*?^```[ \t]*$/gm;

export const normalizeEol = (s) => String(s ?? "").replace(/\r\n?/g, "\n");

export function frontmatter(md) {
  return normalizeEol(md).match(FRONTMATTER)?.[0] ?? null;
}

export function codeBlocks(md) {
  return normalizeEol(md).replace(FRONTMATTER, "").match(FENCE) ?? [];
}

/** Markdown text with frontmatter and fenced code removed. */
export function withoutCode(md) {
  return normalizeEol(md).replace(FRONTMATTER, "").replace(FENCE, "");
}

/** Contiguous runs of lines starting with "|" outside code blocks. */
export function tables(md) {
  return withoutCode(md).match(/(?:^\|.*\|[ \t]*(?:\n|$))+/gm)?.map((t) => t.replace(/\n$/, "")) ?? [];
}

export function linkUrls(md) {
  return [...withoutCode(md).matchAll(/\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)].map((m) => m[1]);
}

/** Prose only: no frontmatter, code, tables, inline code or link URLs (link text kept). */
export function prose(md, { keepInlineCode = false } = {}) {
  let s = withoutCode(md).replace(/(?:^\|.*\|[ \t]*(?:\n|$))+/gm, "");
  s = s.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");
  if (!keepInlineCode) s = s.replace(/`[^`\n]*`/g, " ");
  return s;
}

export function numberTokens(md) {
  return prose(md, { keepInlineCode: true }).match(/\d+(?:[.,]\d+)*/g) ?? [];
}

export function countTells(md) {
  const text = prose(md);
  const byId = {};
  let total = 0;
  for (const t of TELLS) {
    const n = (text.match(t.re) ?? []).length;
    if (n) byId[t.id] = n;
    total += n;
  }
  return { total, byId };
}

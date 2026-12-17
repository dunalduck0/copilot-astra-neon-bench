// Single source of truth for the synthetic bug-report recording. Imported by
// build.mjs (to render frames + audio) and grader/grade.mjs (ground truth).
export const FPS = 5;
export const DURATION_S = 14;
export const FRAME_COUNT = FPS * DURATION_S; // 70
export const WIDTH = 960;
export const HEIGHT = 600;
export const SAMPLE_RATE = 16_000;

export const CLICK_S = 5.0;
export const GLITCH_START_S = 5.0;
export const GLITCH_END_S = 5.4; // exclusive: frames at 5.0 s and 5.2 s show the glitch
export const BEEP_START_S = 5.0;
export const BEEP_TONES = [
  { hz: 880, ms: 150 },
  { hz: 1320, ms: 150 },
];

export const BANNER_TEXT = "Rate feed stalled (E504) - retrying";

export const ROWS = [
  { model: "Corvid-3 Mini", vendor: "Aviary Labs", input: "$0.35", output: "$1.40", context: "128k" },
  { model: "Halcyon 2 Pro", vendor: "Brightfold", input: "$4.20", output: "$16.80", context: "256k" },
  { model: "Larkspur XL", vendor: "Meridian Compute", input: "$9.10", output: "$36.40", context: "200k" },
  { model: "Ostrava 7B Chat", vendor: "Ostrava Collective", input: "$0.12", output: "$0.48", context: "32k" },
  { model: "Quillon Ultra", vendor: "Fennick Systems", input: "$18.00", output: "$72.00", context: "1M" },
];

export const GLITCH = { row: "Larkspur XL", column: "output", from: "$36.40", to: "$3,640.00" };

/** Visual state for frame i (t = i / FPS seconds). */
export function frameState(i) {
  const t = Math.round((i / FPS) * 1000) / 1000;
  const dark = t >= CLICK_S;
  const glitch = t >= GLITCH_START_S && t < GLITCH_END_S;
  // Cursor drifts, travels to the dark-mode toggle, clicks it at 5.0 s, then wanders off.
  const toggle = { x: 884, y: 34 };
  const start = { x: 360, y: 420 };
  const drift = (s) => ({ x: start.x + 40 * Math.sin(s * 2), y: start.y - 30 * s });
  let cursor;
  if (t < 2.0) cursor = drift(t);
  else if (t < CLICK_S) {
    const from = drift(2.0);
    const k = Math.min(1, (t - 2.0) / (CLICK_S - 0.2 - 2.0));
    const e = k * k * (3 - 2 * k);
    cursor = { x: from.x + (toggle.x - from.x) * e, y: from.y + (toggle.y - from.y) * e };
  } else if (t < 7.0) cursor = toggle;
  else {
    const k = Math.min(1, (t - 7.0) / 3);
    cursor = { x: toggle.x - 420 * k, y: toggle.y + 330 * k };
  }
  return {
    t,
    dark,
    banner: glitch,
    glitchPrice: glitch,
    pressed: t >= CLICK_S && t < CLICK_S + 0.2,
    cursor: { x: Math.round(cursor.x), y: Math.round(cursor.y) },
    clock: `14:02:${String(7 + Math.floor(t)).padStart(2, "0")}`,
  };
}

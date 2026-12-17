# Capabilities (verified through the Copilot SDK)

Verified with `npm run models` (`client.listModels()`, `@github/copilot-sdk` 1.0.34,
runtime 1.0.112) on 2026-12-16. Re-run it on your account; catalogs change.

| | `gpt-6.3-astra` | `gemini-4-neon` |
|---|---|---|
| SDK `supportedReasoningEfforts` | low, medium, high, xhigh, max | low, medium, high |
| `defaultReasoningEffort` | not reported | not reported |
| Context / max prompt / max output | 1,050,000 / 1,050,000 / 128,000 | 1,048,576 / 983,040 / 65,536 |
| Supported media types | image/jpeg, png, webp, gif, application/pdf | image/jpeg, png, webp, heic, heif, application/pdf |
| Max images per prompt | 1 | 10 |
| **Native video input** | **unsupported via Copilot** | **unsupported via Copilot** |
| **Native audio input** | **unsupported via Copilot** | **unsupported via Copilot** |
| Frame-rate control (`fps`) | n/a | n/a (the post's `video_metadata.fps` is a Gemini API option, not exposed by Copilot) |
| Catalog list price (USD / 1M: in, cached in, out) | 8.00, 0.40, 40.00 (above 272k: 16.00, 0.80, 60.00) | 3.00, 0.15, 15.00 |

Notes:

- Neon's raw `capabilities.supports.reasoning_effort` also lists `xhigh`, but the SDK's
  `supportedReasoningEfforts` does not; the harness only uses the SDK-advertised list.
- The SDK's message attachments accept images (and the runtime's `view` tool reads
  images from disk). No MP4 or audio attachment type is offered for these models.

## What this means for Test 4 (video + audio bug)

The post's Test 4 sent an MP4 with audio to each vendor's API. That capability is not
available through Copilot for either model, so the **native mode is marked
`unsupported`** and is not run.

Instead `tasks/04-video-audio-bug` runs a clearly separate **shared-derived mode**:
an original synthetic 14-second bug-report clip is rendered as 70 PNG frames at 5 fps
plus a 16 kHz mono WAV soundtrack, and both models get the identical files in their
workspace with the same tools (view images, run Node scripts to analyse the WAV).
Results from this mode measure frame/audio *analysis with tools*, not native video
understanding, and must not be compared with the post's native-video numbers.

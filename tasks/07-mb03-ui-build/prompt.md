Build **Token Tally**, a polished single-page "AI API cost & context estimator", in one shot. Deliver exactly one file: `index.html` in the current directory.

## Hard constraints

- One file, `index.html`, with all CSS and JavaScript inline. No other `.html`, `.js` or `.css` files, no `<script src>`, no stylesheet `<link>`.
- Zero CDNs and zero network requests: no frameworks or libraries (no React/Vue/jQuery/Tailwind/Bootstrap/Chart.js/D3, no ES-module imports), no web fonts, no external images. No `http://`, `https://` or `//` URLs in `src`, `href`, `url(...)` or `@import`.
- Include `<meta name="viewport" content="width=device-width, initial-scale=1">`.
- No console errors. Must work when opened directly from disk (`file://`).
- Everything recalculates live on every `input` event — there is no "Calculate" button.

## Inputs (all `<input type="number">`, with these exact ids)

| id | meaning |
| --- | --- |
| `price-input` | USD per 1M uncached input tokens |
| `price-cached` | USD per 1M cached input tokens |
| `price-output` | USD per 1M output tokens |
| `prompt-tokens` | prompt (input) tokens per request |
| `cached-pct` | percentage (0–100) of the prompt tokens served from cache |
| `output-tokens` | output tokens per request |
| `requests-per-day` | requests per day |
| `days-per-month` | active days per month |
| `subscription` | a flat monthly subscription price in USD to compare against |

Choose sensible defaults so the page shows real numbers on first load.

## Pricing model (implement exactly)

Let `P` = prompt tokens, `c` = cached-pct / 100, `O` = output tokens.

```
cachedTokens   = P * c            (do not round)
uncachedTokens = P - cachedTokens
tier:  0 if P <= 100000
       1 if 100000 < P <= 272000
       2 if P > 272000
inputMult  = 1    (tier 0) | 1.25 (tier 1) | 2   (tier 2)
outputMult = 1    (tier 0) | 1    (tier 1) | 1.5 (tier 2)
inputCost   = (uncachedTokens * price-input + cachedTokens * price-cached) / 1e6 * inputMult
outputCost  = O * price-output / 1e6 * outputMult
perRequest  = inputCost + outputCost
monthlyRequests = requests-per-day * days-per-month
monthly     = perRequest * monthlyRequests
breakeven   = subscription / perRequest     (requests per month at which pay-per-use equals the subscription;
                                             "Infinity" if perRequest is 0)
```

The long-context surcharge applies to the **whole request** once the threshold is crossed (it is a cliff, not a marginal rate). Show the active tier to the user in plain language.

## Outputs (exact ids; each carries a machine-readable `data-value`)

| id | `data-value` |
| --- | --- |
| `cost-per-request` | `perRequest` in USD |
| `cost-monthly` | `monthly` in USD |
| `breakeven` | `breakeven` in requests per month |
| `tier` | `0`, `1` or `2` |

`data-value` must be a plain JavaScript number string at full precision (e.g. `String(x)`; no currency symbols, separators or rounding). The visible text can be formatted however you like (e.g. `$0.11`). Values are checked to within ±0.005 USD (±1 request for `breakeven`).

## Scenario chart

An element `id="chart"` containing a small bar chart (pure HTML/CSS or inline SVG/canvas) that compares the monthly cost of **at least 3 scenarios**. Each bar element has `data-bar="<scenario-key>"` and `data-value="<monthly USD>"`. One of them must be `data-bar="current"` with the same value as `cost-monthly`; pick other meaningful scenarios (e.g. no caching, the subscription price, …). Bars are labelled and scale with their values.

## Presets

At least three `<button data-preset="...">` buttons that fill in usage inputs (prompt tokens, cached %, output tokens, requests/day, days). One must be exactly `data-preset="Long doc / 300k"` and set prompt tokens to `300000`. Presets update all outputs immediately.

## Theme

- A `<button id="theme-toggle">` switches between light and dark themes.
- On first load (nothing saved yet) the theme follows the OS `prefers-color-scheme`.
- The toggle must win over the OS setting **in both directions**: with the OS in dark mode, clicking it must give a genuinely light page (light page background), and with the OS in light mode it must give a genuinely dark page — and clicking again switches back.
- The button label describes the action it will perform: while the light theme is shown, its text contains the word "dark" (e.g. "Dark mode") and not "light"; while the dark theme is shown, it contains "light" and not "dark".
- The page background is set on `body` (or `html`) and reflects the active theme.

## Layout

Looks good on desktop and on a 390 px wide phone, with no horizontal overflow (no sideways scrolling) at 390 px.

When finished, reply with a short summary.

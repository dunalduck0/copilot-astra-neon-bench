The recording shows the Tokenmeter rate card in light mode while the cursor moves up to the "Dark mode" button. The click lands at about 5.0 s and the theme switches to dark. For the next 400 ms (the frames at 5.0 s and 5.2 s), a red banner in the top-right corner reads "Rate feed stalled (E504) - retrying". During the same frames the Output price for Larkspur XL jumps from $36.40 to $3,640.00 and shows in red. By the 5.4 s frame the banner is gone and the price is back to $36.40.

The audio is quiet background noise until a two-tone alert starts at 5.0 s: about 150 ms at roughly 880 Hz, then about 150 ms at roughly 1320 Hz, ending around 5.3 s. Nothing else stands out in the audio.

The recording ends in dark mode with no banner. All five prices are back to their normal values, including Larkspur XL at $36.40.

```json
{
  "sound": { "start_s": 5.0, "tone_count": 2, "description": "Two-tone alert beep: ~880 Hz for ~150 ms, then ~1320 Hz for ~150 ms" },
  "error_text": "Rate feed stalled (E504) - retrying",
  "glitch_start_s": 5.0,
  "glitch_duration_s": 0.4,
  "price_change": { "row": "Larkspur XL", "from": "$36.40", "to": "$3,640.00" },
  "final_state": { "dark_mode": true, "error_banner_visible": false, "prices_correct": true, "description": "Dark theme, no banner, all prices back to normal (Larkspur XL output $36.40)" }
}
```

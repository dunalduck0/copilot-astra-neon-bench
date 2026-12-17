Our little scheduling library (`minute-scheduler`, see `README.md`) has been misbehaving since the last release.

Reports we've collected:

- `npm test` is red.
- Users say next-run times are sometimes wrong: weekly jobs skip a day they should run on, daily jobs fire twice in the same minute, and interval jobs slowly drift off their schedule.
- Durations like `"1h30m"` don't seem to be understood.
- When several jobs are due together the run order is inconsistent from one run to the next.
- One user says that after calling `add()`, the object they passed in looked different.

Please find and fix the bugs. The README describes the intended behaviour. Keep your changes minimal and focused: fix the root causes, don't refactor or restyle unrelated code, and don't change the public API. Run `npm test` before you finish. You may add tests if that helps.

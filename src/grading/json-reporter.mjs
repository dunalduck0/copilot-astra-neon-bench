// node:test reporter that prints one JSON line per leaf test, prefixed with "@@T ".
export default async function* jsonReporter(source) {
  for await (const event of source) {
    if (event.type !== "test:pass" && event.type !== "test:fail") continue;
    const d = event.data;
    if (d.details?.type === "suite") continue;
    const err = d.details?.error;
    const line = {
      name: d.name,
      nesting: d.nesting,
      file: d.file,
      pass: event.type === "test:pass" && !d.skip && !d.todo,
      skipped: Boolean(d.skip),
      ms: d.details?.duration_ms,
      error: err ? String(err.cause?.message ?? err.message ?? err).slice(0, 400) : undefined,
    };
    yield `@@T ${JSON.stringify(line)}\n`;
  }
}

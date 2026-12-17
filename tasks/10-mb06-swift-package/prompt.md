This directory is `ReleaseKit`, a small zero-dependency Swift package we use in our release tooling (semantic versions, license keys, release dates, download URLs and a release manifest format). A previous contributor left it half-finished: it no longer builds in Swift 6 language mode, a few functions are still `fatalError("TODO")`, and several behaviours don't match the spec.

`README.md` is the source of truth for the expected behaviour. Please finish and fix the package so that:

- it builds cleanly with `swift build` in Swift 6 language mode (keep `swift-tools-version:6.0`, strict concurrency) with **no errors and no warnings** in `Sources/`;
- every public type can be shared safely across concurrency domains — fix the design rather than silencing the checker (no `@unchecked Sendable`, `nonisolated(unsafe)` or `@preconcurrency`, and don't lower the language mode);
- all behaviour documented in `README.md` holds, including the edge cases;
- it stays dependency-free (no package dependencies, no Foundation).

Keep the existing public API (type names, method names and signatures used in `Tests/ReleaseKitTests/PublicTests.swift` and documented in the README). Feel free to add more tests. Run `swift test` to check your work before you finish, then reply with a short summary of what you changed.

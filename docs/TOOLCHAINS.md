# Toolchains

| Task | Needs | How the harness finds it |
|---|---|---|
| all | Node.js >= 22.12 (22.5+ for `node:sqlite`) | current `node` |
| 03 Swift→Rust port | Rust stable + clippy | `PATH`, or `~/.cargo/bin` (added automatically) |
| 10 Swift package | Swift 6 | `PATH`; on Windows optionally WSL via `swift.cmd` shim |
| 04, 05, 07 | Chrome / Edge / Chromium | standard install paths or `CHROME_PATH` |

`npm run preflight` prints what was found and which tasks would be `blocked`. A task
whose toolchain is missing is recorded as `blocked` with no model call; it never counts
as a failure.

## Rust

```sh
# Windows (MSVC build tools required) / macOS / Linux
rustup-init -y --default-toolchain stable --profile minimal -c clippy
```

## Swift on Windows through WSL (no sudo)

`scripts/setup-swift-wsl.sh` installs the swift.org Ubuntu tarball into `~/toolchains`,
builds a private sysroot from `apt-get download` packages (no root needed), and writes a
`~/toolchains/swiftw` wrapper that uses the native SwiftPM build system (the default
Swift Build system rejects a custom `SDKROOT`). Then point the harness at it:

```jsonc
// bench.local.json (gitignored)
{ "toolchains": { "swiftWsl": { "distro": "Ubuntu", "swiftBin": "/home/<you>/toolchains/swiftw" } } }
```

The harness writes a `swift.cmd` shim (`wsl.exe -d <distro> --cd "%CD%" -- <swiftBin> %*`)
into a temp dir and prepends it to `PATH` for both the Copilot runtime and the graders,
so `swift build` / `swift test` work from PowerShell in a Windows workspace. Both models
get the identical shim.

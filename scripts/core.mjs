import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
const local = join(
  homedir(),
  ".cargo",
  "bin",
  process.platform === "win32" ? "cargo.exe" : "cargo",
);
const cargo = process.env.CARGO || (existsSync(local) ? local : "cargo");
const run = spawnSync(
  cargo,
  [
    "build",
    "--manifest-path",
    "core/Cargo.toml",
    "--target",
    "wasm32-unknown-unknown",
    "--release",
    "--locked",
  ],
  { stdio: "inherit" },
);
if (run.error) throw run.error;
if (run.status !== 0) process.exit(run.status || 1);
copyFileSync(
  "core/target/wasm32-unknown-unknown/release/seven_codex.wasm",
  "public/reader.wasm",
);

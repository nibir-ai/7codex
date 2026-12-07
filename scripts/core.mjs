import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

process.chdir(fileURLToPath(new URL("../", import.meta.url)));
const manifest = "core/prebuilt.json";
const modules = { reader: "seven_codex", screens: "reader_screens" };

function sources(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = dir + "/" + entry.name;
    return entry.isDirectory() ? sources(path) : path.endsWith(".rs") ? [path] : [];
  });
}
const source = createHash("sha256");
const files = [
  "core/Cargo.toml",
  "core/Cargo.lock",
  "core/screens/Cargo.toml",
  ...sources("core/src"),
  ...sources("core/screens/src"),
];
for (const file of files.sort()) {
  source.update(file).update("\0").update(readFileSync(file, "utf8").replaceAll("\r\n", "\n")).update("\0");
}
const fingerprints = { source: source.digest("hex") };
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
if (process.argv.includes("--if-needed") && existsSync(manifest)) {
  const built = JSON.parse(readFileSync(manifest, "utf8"));
  if (
    built.source === fingerprints.source &&
    Object.keys(modules).every((name) => {
      const path = "public/" + name + ".wasm";
      return existsSync(path) && digest(readFileSync(path)) === built[name];
    })
  )
    process.exit(0);
}
const local = join(homedir(), ".cargo", "bin", process.platform === "win32" ? "cargo.exe" : "cargo");
const cargo = process.env.CARGO || (existsSync(local) ? local : "cargo");
const targetDir = process.env.CARGO_TARGET_DIR || "core/target";
const run = spawnSync(
  cargo,
  [
    "build",
    "--manifest-path",
    "core/Cargo.toml",
    "--workspace",
    "--target-dir",
    targetDir,
    "--target",
    "wasm32-unknown-unknown",
    "--release",
    "--locked",
  ],
  { stdio: "inherit" },
);
if (run.error) throw run.error;
if (run.status !== 0) process.exit(run.status || 1);

function replace(path, bytes) {
  const temporary = path + "." + process.pid + ".tmp";
  writeFileSync(temporary, bytes);
  renameSync(temporary, path);
}
for (const [name, crate] of Object.entries(modules)) {
  const bytes = readFileSync(join(targetDir, "wasm32-unknown-unknown", "release", crate + ".wasm"));
  replace("public/" + name + ".wasm", bytes);
  fingerprints[name] = digest(bytes);
}
replace(manifest, JSON.stringify(fingerprints, null, 2) + "\n");

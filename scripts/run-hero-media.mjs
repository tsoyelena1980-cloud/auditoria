import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";

const candidates = [
  process.env.BASH,
  "bash",
  "C:\\Program Files\\Git\\bin\\bash.exe",
  "C:\\Program Files (x86)\\Git\\bin\\bash.exe",
].filter(Boolean);

const bash = candidates.find((p) => p === "bash" || existsSync(p));
if (!bash) {
  console.error("Не найден bash. Установите Git for Windows или запустите scripts/build-hero-media.sh вручную.");
  process.exit(1);
}

const result = spawnSync(bash, ["scripts/build-hero-media.sh"], {
  stdio: "inherit",
  cwd: process.cwd(),
});

process.exit(result.status ?? 1);

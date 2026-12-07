import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";
import { fileURLToPath } from "node:url";

for (const path of [
  ".env.development.local",
  ".env.local",
  ".env.development",
  ".env",
]) {
  if (existsSync(path)) loadEnvFile(path);
}

const [mode, ...rest] = process.argv.slice(2);
const workerOnly = mode === "--worker-only";
const args = workerOnly ? rest : process.argv.slice(2);
const url = URL.canParse(process.env.SUPABASE_URL ?? "")
  ? new URL(process.env.SUPABASE_URL)
  : null;
const loopback =
  url?.protocol === "http:" &&
  ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
const configured =
  loopback &&
  process.env.SUPABASE_SERVICE_ROLE_KEY &&
  process.env.VERCEL !== "1";
const windows = process.platform === "win32";
const virtualPython = windows ? ".venv/Scripts/python.exe" : ".venv/bin/python";

if (workerOnly && !configured) {
  console.error(
    "Set the local Supabase URL and service role key to start the poll extraction worker.",
  );
  process.exit(1);
}

const worker = configured
  ? spawn(
      existsSync(virtualPython)
        ? virtualPython
        : windows
          ? "python"
          : "python3",
      ["-m", "pipeline.poll_extraction_worker", ...(workerOnly ? args : [])],
      { stdio: "inherit", windowsHide: true },
    )
  : null;
worker?.on("error", (error) => {
  console.error(
    "Could not start the local poll extraction worker.",
    error.message,
  );
  if (workerOnly) process.exitCode = 1;
});

if (workerOnly) {
  worker.on("exit", (code) => {
    process.exitCode = code ?? 1;
  });
} else {
  const nextBin = fileURLToPath(import.meta.resolve("next/dist/bin/next"));
  const next = spawn(process.execPath, [nextBin, "dev", ...args], {
    stdio: "inherit",
    windowsHide: true,
  });
  next.on("error", (error) => {
    console.error(error.message);
    worker?.kill();
    process.exitCode = 1;
  });
  next.on("exit", (code) => {
    worker?.kill();
    process.exitCode = code ?? 1;
  });
  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.on(signal, () => {
      next.kill(signal);
      worker?.kill(signal);
    });
  }
}

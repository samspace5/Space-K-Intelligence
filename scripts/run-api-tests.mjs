import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";

const port = "18787";
const env = {
  ...process.env,
  PORT: port,
  FIREBASE_PROJECT_ID: process.env.GCLOUD_PROJECT || process.env.FIREBASE_PROJECT_ID || "demo-space-k-intelligence",
  API_ORIGIN: `http://127.0.0.1:${port}`,
};

const api = spawn(process.execPath, ["functions/lib/serve.js"], { env, stdio: "inherit" });
let exited = false;
api.on("exit", () => {
  exited = true;
});

async function waitUntilReady() {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    if (exited) throw new Error("API server exited before it was ready.");
    try {
      const response = await fetch(`http://127.0.0.1:${port}/api/health`);
      if (response.ok) return;
    } catch {
      // The process is still binding the port.
    }
    await delay(200);
  }
  throw new Error("API server did not become ready.");
}

function runVitest() {
  return new Promise((resolve, reject) => {
    const child = spawn("npx vitest run --config vitest.emulator.config.ts", {
      stdio: "inherit",
      shell: true,
      env,
    });
    child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`vitest exited ${code}`))));
  });
}

try {
  await waitUntilReady();
  await runVitest();
} finally {
  api.kill("SIGTERM");
}

import { spawn } from "node:child_process";

const env = {
  ...process.env,
  FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080",
  FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099",
  FIREBASE_PROJECT_ID: "demo-space-k-intelligence",
};

const child = spawn(process.execPath, ["--env-file-if-exists=functions/.env", "functions/lib/serve.js"], {
  env,
  stdio: "inherit",
});

child.on("exit", (code) => process.exit(code ?? 1));

import { spawn } from "node:child_process";

const javaHome = process.env.JAVA_HOME?.includes("jdk-21")
  ? process.env.JAVA_HOME
  : "C:\\Program Files\\Eclipse Adoptium\\jdk-21.0.13.10002-hotspot";

const env = {
  ...process.env,
  JAVA_HOME: javaHome,
  Path: `${javaHome}\\bin;${process.env.Path ?? process.env.PATH ?? ""}`,
};

function run(command) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, { stdio: "inherit", shell: true, env, cwd: process.cwd() });
    child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`${command} exited ${code}`))));
  });
}

await run("npm run build --workspace functions");
await run(
  'npx firebase emulators:exec --config firebase.emulator-tests.json --project demo-space-k-intelligence "npx vitest run --config vitest.emulator.config.ts"',
);

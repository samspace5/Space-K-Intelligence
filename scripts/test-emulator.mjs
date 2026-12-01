import { spawn } from "node:child_process";

function javaMajor(bin) {
  return new Promise((resolve) => {
    const child = spawn(bin, ["-version"], { stdio: ["ignore", "pipe", "pipe"] });
    let text = "";
    child.stdout?.on("data", (chunk) => {
      text += chunk;
    });
    child.stderr?.on("data", (chunk) => {
      text += chunk;
    });
    child.on("error", () => resolve(0));
    child.on("exit", () => {
      const match = text.match(/version "(\d+)/);
      resolve(match ? Number(match[1]) : 0);
    });
  });
}

const env = { ...process.env };
const current = await javaMajor(env.JAVA_HOME ? `${env.JAVA_HOME}/bin/java` : "java");
if (current < 21 && process.platform === "win32") {
  const javaHome = "C:\\Program Files\\Eclipse Adoptium\\jdk-21.0.13.10002-hotspot";
  env.JAVA_HOME = javaHome;
  env.Path = `${javaHome}\\bin;${env.Path ?? env.PATH ?? ""}`;
}

function run(command) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, { stdio: "inherit", shell: true, env, cwd: process.cwd() });
    child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`${command} exited ${code}`))));
  });
}

await run("npm run build --workspace functions");
await run(
  'npx firebase emulators:exec --config firebase.emulator-tests.json --project demo-space-k-intelligence "node scripts/run-api-tests.mjs"',
);

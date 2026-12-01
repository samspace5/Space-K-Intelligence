import http from "node:http";
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const bundlePath = path.join(root, "server/vercel-handler.js");
const source = readFileSync(bundlePath, "utf8");

if (source.includes("functions/src/") || /from\s+["']\.\.?\//.test(source)) {
  throw new Error("The Vercel handler bundle still imports project source. It must be one file.");
}
for (const specifier of ["firebase-admin/", "@google/genai"]) {
  if (!source.includes(specifier)) throw new Error(`The bundle does not import ${specifier} as a real package.`);
}

process.env.FIRESTORE_EMULATOR_HOST ??= "127.0.0.1:8080";
process.env.FIREBASE_AUTH_EMULATOR_HOST ??= "127.0.0.1:9099";
process.env.FIREBASE_PROJECT_ID ??= "demo-space-k-intelligence";

const probePath = path.join(root, "api/callables/probe.mjs");
writeFileSync(
  probePath,
  'import { handleNodeRequest } from "../../server/vercel-handler.js";\nexport { handleNodeRequest };\n',
);
let handleNodeRequest;
try {
  ({ handleNodeRequest } = await import(pathToFileURL(probePath).href));
} finally {
  rmSync(probePath);
}

const server = http.createServer((req, res) => {
  const withQuery = req;
  withQuery.query = { name: "createOrganization" };
  return handleNodeRequest(withQuery, res, "createOrganization");
});

await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const address = server.address();
if (!address || typeof address === "string") throw new Error("The check server did not bind a port.");
const port = address.port;

try {
  const response = await fetch(`http://127.0.0.1:${port}/api/callables/createOrganization`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: "http://127.0.0.1:5173" },
    body: JSON.stringify({ data: { name: "Nope", websiteUrl: "https://example.com/" } }),
  });
  const body = await response.json();
  if (response.status !== 401 || body.error?.status !== "UNAUTHENTICATED") {
    throw new Error(`Expected 401 UNAUTHENTICATED, got ${response.status} ${JSON.stringify(body)}`);
  }
  console.log("vercel handler loaded and rejected a signed-out call");
} finally {
  await new Promise((resolve) => server.close(resolve));
}

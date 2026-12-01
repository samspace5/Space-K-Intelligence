import { createServer } from "node:http";
import { handleNodeRequest, writeJson } from "./node-handler";

const port = Number(process.env.PORT ?? "8787");
const host = "127.0.0.1";

const server = createServer((req, res) => {
  const path = (req.url ?? "").split("?")[0] ?? "";
  if (req.method === "GET" && path === "/api/health") {
    writeJson(res, 200, { ok: true });
    return;
  }
  if (path.startsWith("/api/callables/")) {
    void handleNodeRequest(req, res);
    return;
  }
  writeJson(res, 404, { error: { status: "NOT_FOUND", message: "That action does not exist." } });
});

server.listen(port, host, () => {
  console.log(`API listening on http://${host}:${port}`);
});

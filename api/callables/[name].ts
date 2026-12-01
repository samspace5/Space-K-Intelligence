import type { IncomingMessage, ServerResponse } from "node:http";
import { handleNodeRequest } from "../../functions/src/node-handler";

export const maxDuration = 120;

type RequestWithQuery = IncomingMessage & { query?: { name?: string | string[] } };

export default function handler(req: RequestWithQuery, res: ServerResponse) {
  const queryName = Array.isArray(req.query?.name) ? req.query.name[0] : req.query?.name;
  return handleNodeRequest(req, res, queryName);
}

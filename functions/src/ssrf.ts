import { lookup } from "node:dns/promises";
import { isIP, BlockList } from "node:net";

export const MAX_BYTES = 512_000;
export const MAX_REDIRECTS = 3;
export const TIMEOUT_MS = 10_000;

const blockList = new BlockList();
blockList.addSubnet("0.0.0.0", 8, "ipv4");
blockList.addSubnet("10.0.0.0", 8, "ipv4");
blockList.addSubnet("100.64.0.0", 10, "ipv4");
blockList.addSubnet("127.0.0.0", 8, "ipv4");
blockList.addSubnet("169.254.0.0", 16, "ipv4");
blockList.addSubnet("172.16.0.0", 12, "ipv4");
blockList.addSubnet("192.0.0.0", 24, "ipv4");
blockList.addSubnet("192.0.2.0", 24, "ipv4");
blockList.addSubnet("192.168.0.0", 16, "ipv4");
blockList.addSubnet("198.51.100.0", 24, "ipv4");
blockList.addSubnet("203.0.113.0", 24, "ipv4");
blockList.addSubnet("224.0.0.0", 4, "ipv4");
blockList.addSubnet("240.0.0.0", 4, "ipv4");
blockList.addAddress("::", "ipv6");
blockList.addAddress("::1", "ipv6");
blockList.addSubnet("fc00::", 7, "ipv6");
blockList.addSubnet("fe80::", 10, "ipv6");
blockList.addSubnet("ff00::", 8, "ipv6");

const BLOCKED_HOSTS = new Set(["localhost", "metadata.google.internal", "metadata.internal"]);

export class SsrfError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SsrfError";
  }
}

export function isBlockedIp(address: string) {
  const lowered = address.toLowerCase();
  const mapped = lowered.startsWith("::ffff:") ? lowered.slice("::ffff:".length) : lowered;
  const family = isIP(mapped);
  if (family === 0) return true;
  return blockList.check(mapped, family === 4 ? "ipv4" : "ipv6");
}

function assertUrl(input: string) {
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    throw new SsrfError("Enter an http or https URL.");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new SsrfError("Only http and https URLs are allowed.");
  if (url.username || url.password) throw new SsrfError("URLs with credentials are not allowed.");
  if (url.port && url.port !== "80" && url.port !== "443") throw new SsrfError("Only ports 80 and 443 are allowed.");
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!host || BLOCKED_HOSTS.has(host) || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) {
    throw new SsrfError("That host is not public.");
  }
  if (/^\d+$/.test(host)) throw new SsrfError("That host is not public.");
  if (isIP(host) && isBlockedIp(host)) throw new SsrfError("That host is not public.");
  if (!host.includes(".") && !isIP(host)) throw new SsrfError("That host is not public.");
  return url;
}

export async function defaultLookup(hostname: string) {
  if (isIP(hostname)) return [hostname];
  const records = await lookup(hostname, { all: true, verbatim: true });
  return records.map((record) => record.address);
}

export async function resolvePublicAddresses(hostname: string, resolve: (host: string) => Promise<string[]> = defaultLookup) {
  const host = hostname.replace(/^\[|\]$/g, "");
  let addresses: string[];
  try {
    addresses = await resolve(host);
  } catch {
    throw new SsrfError("The website host could not be resolved.");
  }
  if (addresses.length === 0 || addresses.some((address) => isBlockedIp(address))) {
    throw new SsrfError("That host is not public.");
  }
  return addresses;
}

type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

async function readLimited(response: Response) {
  const declared = Number(response.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > MAX_BYTES) throw new SsrfError("The response was too large.");
  const reader = response.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let received = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    received += value.byteLength;
    if (received > MAX_BYTES) {
      await reader.cancel();
      throw new SsrfError("The response was too large.");
    }
    chunks.push(value);
  }
  return new TextDecoder().decode(Buffer.concat(chunks));
}

async function pinnedFetch(target: URL, address: string, signal: AbortSignal, fetchImpl?: FetchLike) {
  const headers = {
    accept: "text/html,application/xhtml+xml,text/plain;q=0.9",
    "user-agent": "SpaceKIntelligenceBot/0.1",
  };
  if (fetchImpl) return fetchImpl(target.href, { method: "GET", redirect: "manual", headers, signal });
  const { Agent, fetch: undiciFetch } = await import("undici");
  const family = isIP(address) === 6 ? 6 : 4;
  const dispatcher = new Agent({
    connect: {
      timeout: TIMEOUT_MS,
      lookup(_hostname, options, callback) {
        const done = typeof options === "function" ? options : callback;
        const all = typeof options === "object" && options !== null && "all" in options && Boolean(options.all);
        if (all) done(null, [{ address, family }]);
        else done(null, address, family);
      },
    },
  });
  return undiciFetch(target, { method: "GET", redirect: "manual", headers, signal, dispatcher }) as unknown as Promise<Response>;
}

export async function fetchPublicUrl(input: string, deps?: { lookup?: (host: string) => Promise<string[]>; fetchImpl?: FetchLike }) {
  let current = assertUrl(input);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const addresses = await resolvePublicAddresses(current.hostname, deps?.lookup);
    const signal = AbortSignal.timeout(TIMEOUT_MS);
    let response: Response;
    try {
      response = await pinnedFetch(current, addresses[0], signal, deps?.fetchImpl);
    } catch (error) {
      if (error instanceof SsrfError) throw error;
      throw new SsrfError("The website could not be fetched.");
    }
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get("location");
      if (!location) throw new SsrfError("The website returned a redirect without a destination.");
      if (hop === MAX_REDIRECTS) throw new SsrfError("The website redirected too many times.");
      current = assertUrl(new URL(location, current).href);
      continue;
    }
    if (response.status !== 200) throw new SsrfError(`The website did not return a page (${response.status}).`);
    const type = (response.headers.get("content-type") ?? "").toLowerCase();
    if (!type.includes("text/html") && !type.includes("text/plain") && !type.includes("application/xhtml+xml")) {
      throw new SsrfError("The page type is not supported.");
    }
    const body = await readLimited(response);
    return { finalUrl: current.href, status: response.status, body };
  }
  throw new SsrfError("The website redirected too many times.");
}

import { describe, expect, it, vi } from "vitest";
import { fetchPublicUrl, isBlockedIp } from "../../functions/src/ssrf";

describe("SSRF fetcher", () => {
  it("blocks private, loopback, link-local, and metadata addresses", () => {
    for (const address of ["127.0.0.1", "10.1.1.1", "192.168.0.5", "172.16.0.4", "169.254.169.254", "::1", "fd00::1", "fe80::1"]) {
      expect(isBlockedIp(address)).toBe(true);
    }
    expect(isBlockedIp("8.8.8.8")).toBe(false);
    expect(isBlockedIp("::ffff:127.0.0.1")).toBe(true);
  });

  it("does not follow a redirect onto a loopback address", async () => {
    const fetchImpl = vi.fn(async () => new Response("", { status: 302, headers: { location: "http://127.0.0.1/latest/meta-data" } }));
    await expect(
      fetchPublicUrl("https://example.com/start", {
        lookup: async () => ["8.8.8.8"],
        fetchImpl,
      }),
    ).rejects.toThrow(/not public/);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("rejects a public name that resolves to a private address", async () => {
    const fetchImpl = vi.fn();
    await expect(
      fetchPublicUrl("https://example.com/", {
        lookup: async () => ["10.0.0.8"],
        fetchImpl,
      }),
    ).rejects.toThrow(/not public/);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("rejects non-http URLs, credentials, and unapproved ports", async () => {
    await expect(fetchPublicUrl("file:///etc/passwd")).rejects.toThrow(/http/);
    await expect(fetchPublicUrl("http://user:pass@example.com/")).rejects.toThrow(/credentials/);
    await expect(fetchPublicUrl("http://example.com:8080/")).rejects.toThrow(/ports/);
    await expect(fetchPublicUrl("http://169.254.169.254/")).rejects.toThrow(/not public/);
    await expect(fetchPublicUrl("http://2130706433/")).rejects.toThrow(/not public/);
  });

  it("returns a public HTML page without following the hostname after DNS", async () => {
    const fetchImpl = vi.fn(async (url: string) => {
      expect(url).toBe("https://example.com/about");
      return new Response("<html><title>Example</title><p>Hello</p></html>", {
        status: 200,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    });
    const page = await fetchPublicUrl("https://example.com/about", {
      lookup: async () => ["8.8.8.8"],
      fetchImpl,
    });
    expect(page.finalUrl).toContain("example.com");
    expect(page.body).toContain("Hello");
  });
});

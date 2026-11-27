import { parse } from "node-html-parser";
import { fetchPublicUrl } from "./ssrf";

const KEY_PAGE = /about|product|service|pricing|case-stud|customers|industr|solutions|\/work\b|platform/i;

export type CrawlPage = { url: string; title: string; text: string; excerpt: string; fetchedAt: string };

export function extractPage(html: string, url: string) {
  const root = parse(html);
  root.querySelectorAll("script,style,noscript,svg,iframe,template").forEach((node) => node.remove());
  const title = root.querySelector("title")?.text.trim() ?? "";
  const text = (root.textContent ?? "").replace(/\s+/g, " ").trim();
  const links = root.querySelectorAll("a").map((anchor) => anchor.getAttribute("href") ?? "").filter(Boolean);
  return { url, title, text, links };
}

export function selectKeyLinks(hrefs: string[], pageUrl: string) {
  const base = new URL(pageUrl);
  const seen = new Set<string>([normalPath(base)]);
  const selected: string[] = [];
  for (const href of hrefs) {
    if (!href || href.startsWith("#") || /^(mailto:|tel:|javascript:|data:)/i.test(href)) continue;
    let url: URL;
    try {
      url = new URL(href, base);
    } catch {
      continue;
    }
    if (url.origin !== base.origin || (url.protocol !== "http:" && url.protocol !== "https:")) continue;
    url.hash = "";
    const key = normalPath(url);
    if (seen.has(key) || !KEY_PAGE.test(`${url.pathname} ${url.href}`)) continue;
    seen.add(key);
    selected.push(url.href);
    if (selected.length >= 5) break;
  }
  return selected;
}

function normalPath(url: URL) {
  return `${url.origin}${url.pathname.replace(/\/$/, "")}`;
}

export async function crawlWebsite(startUrl: string, shouldStop: () => Promise<boolean> = async () => false) {
  const home = await fetchPublicUrl(startUrl);
  const homePage = extractPage(home.body, home.finalUrl);
  const pages: CrawlPage[] = [toCrawlPage(homePage)];
  if (await shouldStop()) return pages;
  for (const link of selectKeyLinks(homePage.links, home.finalUrl)) {
    if (await shouldStop()) break;
    try {
      const next = await fetchPublicUrl(link);
      pages.push(toCrawlPage(extractPage(next.body, next.finalUrl)));
    } catch {
      continue;
    }
  }
  return pages;
}

function toCrawlPage(page: { url: string; title: string; text: string }): CrawlPage {
  const text = page.text.slice(0, 15_000);
  return {
    url: page.url,
    title: page.title.slice(0, 180),
    text,
    excerpt: text.slice(0, 240),
    fetchedAt: new Date().toISOString(),
  };
}

export function combinedTextLength(pages: CrawlPage[]) {
  return pages.reduce((sum, page) => sum + page.text.trim().length, 0);
}

import { describe, expect, test } from "vitest";
import {
  crawlablePath,
  extractHrefs,
  extractScriptSrcs,
  formatBytes,
  measureHtml,
} from "./page-metrics";

const BASE = "http://localhost:3001";

describe("measureHtml", () => {
  test("counts elements outside scripts and the React payload share", () => {
    const react = '<script>self.__next_f.push([1,"x"])</script>';
    const html = `<html><body><div><a href="/">x</a></div>${react}<script src="/a.js"></script></body></html>`;
    const m = measureHtml(html);
    expect(m.elements).toBe(4); // html, body, div, a
    expect(m.htmlBytes).toBe(Buffer.byteLength(html));
    expect(m.reactDataShare).toBeCloseTo(react.length / html.length, 5);
    expect(m.gzipBytes).toBeGreaterThan(0);
  });
});

describe("links", () => {
  test("hrefs (with &amp; decoded) and script sources", () => {
    const html =
      '<a class="x" href="/?date=2026-12-02&amp;page=2">a</a><script src="/_next/a.js"></script><script src="/_next/a.js"></script>';
    expect(extractHrefs(html)).toEqual(["/?date=2026-12-02&page=2"]);
    expect(extractScriptSrcs(html)).toEqual(["/_next/a.js"]);
  });
});

describe("crawlablePath", () => {
  test.each([
    ["/", "/"],
    ["/?date=2026-12-02", "/?date=2026-12-02"],
    ["/films", "/films"],
    [
      "/films/alien-348?page=2&date=2026-12-02",
      "/films/alien-348?date=2026-12-02&page=2",
    ],
    [
      "/cinemas/odeon-greenwich?date=2026-12-02",
      "/cinemas/odeon-greenwich?date=2026-12-02",
    ],
    [`${BASE}/films`, "/films"],
  ])("%s → %s", (href, expected) => {
    expect(crawlablePath(href, BASE)).toBe(expected);
  });

  test.each([
    "https://www.odeon.co.uk/book", // external
    "/?area=north", // a filtered view
    "/?q=dune",
    "/_next/static/x.js",
    "/films/alien/extra",
    "mailto:x@example.com",
  ])("%s is skipped", (href) => {
    expect(crawlablePath(href, BASE)).toBeNull();
  });
});

test("formatBytes", () => {
  expect(formatBytes(5_250_000)).toBe("5.25 MB");
  expect(formatBytes(241_000)).toBe("241 KB");
});

import { describe, expect, it } from "vitest";
import { githubPath, isHttpUrl, parsePrUrl } from "./urls";

describe("parsePrUrl", () => {
  it("reads the owner, repo and number", () => {
    expect(parsePrUrl("https://github.com/org/repo/pull/42")).toEqual({ owner: "org", repo: "repo", number: 42 });
  });

  it("accepts a trailing slash and surrounding spaces", () => {
    expect(parsePrUrl("  https://github.com/o/r.js/pull/7/ ")).toEqual({ owner: "o", repo: "r.js", number: 7 });
  });

  it.each([
    "http://github.com/o/r/pull/1",
    "https://github.com/o/r/issues/1",
    "https://gitlab.com/o/r/pull/1",
    "https://github.com/o/r/pull/1/files",
    "https://github.com/o/r/pull/abc",
    "javascript:alert(1)",
    "",
  ])("rejects %j", (url) => {
    expect(parsePrUrl(url)).toBeUndefined();
  });
});

describe("isHttpUrl", () => {
  it.each(["https://example.com", "http://localhost:3000/x", "HTTPS://EXAMPLE.COM/a"])("accepts %j", (url) => {
    expect(isHttpUrl(url)).toBe(true);
  });

  it.each(["javascript:alert(1)", "data:text/html,hi", "simulated://project/1/releases/v1.2-critical", "//example.com", "", undefined])(
    "rejects %j",
    (url) => {
      expect(isHttpUrl(url)).toBe(false);
    },
  );
});

describe("githubPath", () => {
  it("drops the GitHub origin", () => {
    expect(githubPath("https://github.com/org/repo")).toBe("org/repo");
    expect(githubPath("https://www.github.com/org/repo/pull/3")).toBe("org/repo/pull/3");
  });

  it("leaves other URLs unchanged", () => {
    expect(githubPath("https://gitlab.com/org/repo")).toBe("https://gitlab.com/org/repo");
  });
});

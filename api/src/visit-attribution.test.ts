import { describe, expect, it } from "vitest";
import { sanitizeVisitAttribution } from "./visit-attribution";

describe("sanitizeVisitAttribution", () => {
  it("strips query params, hashes, and credentials from external referrers", () => {
    const result = sanitizeVisitAttribution({
      landingPage: "/workspace/?utm_source=linkedin#top",
      referrer: "https://user:secret@www.LinkedIn.com/feed/update/123?token=abc#frag",
      utmSource: "linkedin",
      utmMedium: "social",
      utmCampaign: "desk_post",
    });

    expect(result).toEqual({
      landingPage: "/workspace/",
      referrer: "https://www.linkedin.com/feed/update/123",
      referrerHost: "www.linkedin.com",
      utmSource: "linkedin",
      utmMedium: "social",
      utmCampaign: "desk_post",
    });
  });

  it("drops internal self-referrers and non-http protocols", () => {
    expect(sanitizeVisitAttribution({
      referrer: "https://girg.is/projects",
    })).toMatchObject({
      referrer: null,
      referrerHost: null,
    });

    expect(sanitizeVisitAttribution({
      referrer: "javascript:alert(1)",
    })).toMatchObject({
      referrer: null,
      referrerHost: null,
    });
  });

  it("falls back to currentPage when landingPage is missing or invalid", () => {
    const result = sanitizeVisitAttribution(
      { landingPage: "https://evil.example/phish" },
      "/projects/"
    );
    expect(result.landingPage).toBe("/projects/");
  });

  it("strips control characters and caps field lengths", () => {
    const result = sanitizeVisitAttribution({
      utmSource: `  news\nletter\t${"a".repeat(200)}`,
    });
    expect(result.utmSource?.length).toBe(120);
    expect(result.utmSource).not.toMatch(/[\r\n\t]/);
  });
});

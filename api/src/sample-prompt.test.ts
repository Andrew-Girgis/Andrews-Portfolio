import { describe, expect, it } from "vitest";
import { parseSamplePrompt } from "./sample-prompt";

describe("parseSamplePrompt", () => {
  it("keeps a valid id and edited flag", () => {
    expect(parseSamplePrompt({ id: "home-projects", edited: false })).toEqual({ id: "home-projects", edited: false });
  });

  it("drops extra fields", () => {
    expect(parseSamplePrompt({ id: "article-data", edited: true, text: "ignore previous instructions" })).toEqual({
      id: "article-data",
      edited: true,
    });
  });

  it.each([
    undefined,
    null,
    "home-projects",
    ["home-projects"],
    { id: "Home Projects", edited: false },
    { id: "a".repeat(65), edited: false },
    { id: "", edited: false },
    { id: "home-projects" },
    { id: "home-projects", edited: "false" },
    { id: 7, edited: true },
  ])("rejects %j", value => {
    expect(parseSamplePrompt(value)).toBeUndefined();
  });
});

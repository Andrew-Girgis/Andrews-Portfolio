import { afterEach, describe, expect, it, vi } from "vitest";
import app from "./index";

const create = vi.hoisted(() => vi.fn());
vi.mock("./openai", async (importOriginal) => ({
  ...await importOriginal<typeof import("./openai")>(),
  getOpenAI: () => ({ chat: { completions: { create } } }),
}));

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  create.mockReset();
});

describe("Toronto greeting", () => {
  it.each([
    ["2026-03-08T06:59Z", "2026-03-08", "01:59", "Sunday"],
    ["2026-03-08T07:00Z", "2026-03-08", "03:00", "Sunday"],
    ["2026-11-01T05:59Z", "2026-11-01", "01:59", "Sunday"],
    ["2026-11-01T06:00Z", "2026-11-01", "01:00", "Sunday"],
    ["2027-01-01T04:59Z", "2026-12-31", "23:59", "Thursday"],
    ["2027-01-01T05:00Z", "2027-01-01", "00:00", "Friday"],
  ])("uses the same local time for KV, holidays and the prompt at %s", async (utc, date, time, weekday) => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(utc));
    const cache = { get: vi.fn().mockResolvedValue(null), put: vi.fn() };
    const holidays = vi.fn().mockResolvedValue(Response.json([{ date, name: "Test holiday" }]));
    vi.stubGlobal("fetch", holidays);
    create.mockResolvedValue({ choices: [{ message: { content: "Hello!" } }] });

    await app.request("/api/greeting", {}, {
      ALLOWED_ORIGINS: "https://girg.is",
      GREETING_CACHE: cache,
      OPENAI_API_KEY: "test",
    });

    const key = `greeting:${date}:${time.slice(0, 2)}`;
    expect(cache.get).toHaveBeenCalledWith(key);
    expect(cache.put).toHaveBeenCalledWith(key, "Hello!", { expirationTtl: 900 });
    expect(holidays).toHaveBeenCalledWith(`https://date.nager.at/api/v3/publicholidays/${date.slice(0, 4)}/CA`);
    expect(create.mock.calls[0][0].messages[1].content).toBe(`${date}, ${time}, ${weekday}, today is Test holiday`);
  });
});

import { Context } from "hono";
import { Env, GreetingResponse } from "./types";
import { CHAT_MODEL_PARAMS, getOpenAI } from "./openai";
import { GREETING_SYSTEM_PROMPT } from "./system-prompt";

const CACHE_DURATION = 15 * 60;
const torontoClock = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Toronto",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  weekday: "long",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

async function getHoliday(today: string): Promise<string> {
  try {
    const year = today.slice(0, 4);
    const response = await fetch(`https://date.nager.at/api/v3/publicholidays/${year}/CA`);
    if (!response.ok) return "";
    const holidays = await response.json() as Array<{ date: string; name: string }>;
    const todayHoliday = holidays.find((h) => h.date === today);
    return todayHoliday ? `today is ${todayHoliday.name}` : "";
  } catch {
    return "";
  }
}

export async function handleGreeting(c: Context<{ Bindings: Env }>): Promise<Response> {
  // Use one instant for the cache, prompt and holiday, even if KV returns after midnight.
  const { year, month, day, hour, minute, weekday } = Object.fromEntries(
    torontoClock.formatToParts(new Date()).map(({ type, value }) => [type, value])
  );
  const today = `${year}-${month}-${day}`;
  const cacheKey = `greeting:${today}:${hour}`;

  try {
    const cached = await c.env.GREETING_CACHE.get(cacheKey);
    if (cached) {
      return c.json({ text: cached } as GreetingResponse);
    }
  } catch {
    // KV miss, continue
  }

  if (!c.env.OPENAI_API_KEY) {
    return c.json({ text: "Welcome!" } as GreetingResponse);
  }

  try {
    const timeInfo = `${today}, ${hour}:${minute}, ${weekday}`;
    const holiday = await getHoliday(today);
    const userContent = holiday ? `${timeInfo}, ${holiday}` : timeInfo;

    const openai = getOpenAI(c.env);
    const completion = await openai.chat.completions.create({
      ...CHAT_MODEL_PARAMS,
      messages: [
        { role: "system", content: GREETING_SYSTEM_PROMPT },
        { role: "user", content: userContent },
      ],
      max_completion_tokens: 15,
    });

    const greeting = completion.choices[0]?.message?.content?.trim() || "Welcome!";

    try {
      await c.env.GREETING_CACHE.put(cacheKey, greeting, { expirationTtl: CACHE_DURATION });
    } catch {
      // Cache write failure is non-critical
    }

    return c.json({ text: greeting } as GreetingResponse);
  } catch (error) {
    console.error("Greeting error:", error);
    return c.json({ text: "Welcome!" } as GreetingResponse);
  }
}

import OpenAI from "openai";
import { Env } from "./types";

export const CHAT_MODEL = "gpt-6-luna";

/**
 * Shared settings for every chat completion. GPT-6 Luna reasons by default, and Chat Completions
 * only supports function calling (the booking tool) when reasoning is off. Reasoning tokens would
 * also use up the small output limits.
 */
export const CHAT_MODEL_PARAMS = {
  model: CHAT_MODEL,
  // openai v4 types predate "none"; the API accepts it.
  reasoning_effort: "none" as unknown as "low",
};

let openaiInstance: OpenAI | null = null;

export function getOpenAI(env: Env): OpenAI {
  if (openaiInstance) return openaiInstance;

  openaiInstance = new OpenAI({ apiKey: env.OPENAI_API_KEY });

  return openaiInstance;
}

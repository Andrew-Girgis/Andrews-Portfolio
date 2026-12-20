import type { SamplePrompt } from "@/data/samplePrompts";

export type AcceptMethod = "tab" | "enter" | "arrow" | "tap";

// Shuffle once per page load. A rare prompt joins the pool only on some loads.
export function shufflePrompts(prompts: SamplePrompt[], random = Math.random): SamplePrompt[] {
  const pool = prompts.filter(prompt => prompt.rare === undefined || random() < prompt.rare);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool;
}

// GA is loaded only in production outside demo mode. Without it, events are dropped.
function track(name: string, params: Record<string, string | boolean>) {
  const gtag = (window as unknown as { gtag?: (...args: unknown[]) => void }).gtag;
  gtag?.("event", name, params);
}

// The last accepted prompt, until the visitor sends it or clears the input.
let accepted: { id: string; text: string } | null = null;

export function acceptSamplePrompt(prompt: SamplePrompt, method: AcceptMethod) {
  accepted = { id: prompt.id, text: prompt.text };
  track("sample_prompt_accept", { prompt_id: prompt.id, page: location.pathname, method });
}

export function forgetSamplePrompt() {
  accepted = null;
}

// Call once when a message is sent. Returns the prompt it came from, if any.
export function takeSamplePrompt(message: string): { id: string; edited: boolean } | undefined {
  if (!accepted) return undefined;
  const sample = { id: accepted.id, edited: message.trim() !== accepted.text.trim() };
  accepted = null;
  track("sample_prompt_send", { prompt_id: sample.id, page: location.pathname, edited: sample.edited });
  return sample;
}

// The sample prompt a chat message came from (site issue #59), for Langfuse only.
// It is client data: keep only a well-formed id and flag, and never pass it to the model.
const SAMPLE_PROMPT_ID = /^[a-z0-9-]{1,64}$/;

export interface SamplePromptTag {
  id: string;
  edited: boolean;
}

export function parseSamplePrompt(value: unknown): SamplePromptTag | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const { id, edited } = value as Record<string, unknown>;
  if (typeof id !== "string" || !SAMPLE_PROMPT_ID.test(id) || typeof edited !== "boolean") return undefined;
  return { id, edited };
}

const resources = {
  id: "resources",
  label: "Resources",
  description: "Content, books, podcasts, videos, posts, and other resources I recommend.",
} as const;

export const enabledOptionalSections = import.meta.env.PUBLIC_FEATURE_RESOURCES === "true" ? [resources] : [];

export const replayEnabled =
  import.meta.env.PUBLIC_FEATURE_REPLAY === "true" ||
  (import.meta.env.DEV && import.meta.env.PUBLIC_FEATURE_REPLAY !== "false");

// Keep the private preview independent of the production chat and booking endpoints.
export const chatDemo = import.meta.env.PUBLIC_CHAT_DEMO === "true" ||
  (import.meta.env.DEV && import.meta.env.PUBLIC_CHAT_DEMO !== "false");

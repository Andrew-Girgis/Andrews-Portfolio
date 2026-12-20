import type { ClientDirective } from "astro";

// client:afterload hydrates after the window load event and an idle moment, so a
// large island (the page chat) never delays the load event. Safari has no
// requestIdleCallback; it waits a short timeout instead.
const afterload: ClientDirective = load => {
  const hydrate = async () => (await load())();
  const idle = () => "requestIdleCallback" in window
    ? requestIdleCallback(() => void hydrate(), { timeout: 2000 })
    : setTimeout(() => void hydrate(), 200);
  if (document.readyState === "complete") idle();
  else addEventListener("load", idle, { once: true });
};
export default afterload;

declare module "astro" {
  interface AstroClientDirectives {
    "client:afterload"?: boolean;
  }
}

// Brings the logo to life. The still drawing is already in the page (Logo.astro).
import { createHead } from "./brain";
import { svgHead } from "./head-svg";
import { followField } from "./field";

const root = document.documentElement;

// The logo is drawn the way the edition draws. Only Stippling needs its own, so only it pays for the dots.
const dotted = () => root.dataset.edition === "stipple";

async function start(link: HTMLAnchorElement) {
  const intro = root.classList.contains("logo-wait");
  const dots = dotted() ? await import("./dots") : null;
  const body = svgHead(link.querySelector(".head"));
  body.dress(dots);
  // Past four seconds the still logo is already showing, so taking it away to play the intro would look broken.
  const head = createHead(body, link, { intro: intro && performance.now() < 4000 });
  root.classList.remove("logo-wait");
  link.dataset.live = "";

  const dress = async () => {
    const next = dotted() ? await import("./dots") : null;
    if (!!next === dotted()) body.dress(next);
  };
  new MutationObserver(dress).observe(root, { attributeFilter: ["data-edition"] });
  if (!!dots !== dotted()) dress();
  new MutationObserver(() => head.glint()).observe(root, { attributeFilter: ["data-mode"] });

  link.addEventListener("click", event => {
    if (location.pathname !== "/" || event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    head.click();
  });

  for (const a of document.querySelectorAll('nav[aria-label="Main"] a')) {
    const look = () => {
      const box = a.getBoundingClientRect();
      head.hold(box.left + box.width / 2, box.top + box.height / 2, 1.2);
    };
    a.addEventListener("pointerenter", (event: PointerEvent) => { if (event.pointerType === "mouse") look(); });
    a.addEventListener("pointerleave", head.release);
    a.addEventListener("focus", () => { if (a.matches(":focus-visible")) look(); });
    a.addEventListener("blur", head.release);
  }

  // The chat redraws itself, so watch what it shows rather than hook into it.
  const chat = document.querySelector(".journal-chat")?.parentElement;
  if (!chat) return;
  let field: HTMLInputElement, waiting = false;
  const read = () => {
    const input = chat.querySelector<HTMLInputElement>("input.journal-input");
    if (input && input !== field) { field = input; followField(input, head); }
    const now = !!chat.querySelector(".reply-loader");
    if (now === waiting) return;
    waiting = now;
    head.think(now);
    if (now) return;
    if (chat.querySelector("[data-error]")) head.shake();
    else head.nod();
  };
  new MutationObserver(read).observe(chat, { childList: true, subtree: true });
  read();
}

const link = document.querySelector<HTMLAnchorElement>(".logo");
if (link) start(link);

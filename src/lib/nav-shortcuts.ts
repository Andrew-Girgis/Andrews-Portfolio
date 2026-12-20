// Single-key tab navigation (#62): H Home, S Services, W Writing, P Projects.
// The keys come from the main nav, so the layout is the single source of truth.

const editable = "input, textarea, select, [contenteditable]:not([contenteditable=false]), [role=textbox]";

function blocked(event: KeyboardEvent): boolean {
  if (event.defaultPrevented || event.repeat || event.isComposing) return true;
  if (event.ctrlKey || event.metaKey || event.altKey) return true;
  const target = event.target instanceof Element ? event.target : null;
  if (target?.closest(editable)) return true;
  const focused = document.activeElement;
  if (focused instanceof Element && focused.closest(editable)) return true;
  // Leave the keys alone while a menu, dialog or figure card is open.
  if (document.querySelector("dialog[open]")) return true;
  // Older engines throw on :popover-open; they have no popovers to be open.
  try {
    return Boolean(document.querySelector("#proofs:popover-open, #myth-card:popover-open"));
  } catch {
    return false;
  }
}

function bind() {
  const links = new Map<string, HTMLAnchorElement>();
  document.querySelectorAll<HTMLAnchorElement>('nav[aria-label="Main"] a[data-shortcut]').forEach(link => {
    links.set(link.dataset.shortcut, link);
  });
  if (!links.size) return;

  document.addEventListener("keydown", event => {
    if (event.key.length !== 1) return;
    const link = links.get(event.key.toLowerCase());
    if (!link || blocked(event)) return;
    event.preventDefault();
    // W on an article still returns to the Writing index; only the exact page is a no-op.
    if (location.pathname === link.pathname) return;
    location.assign(link.href);
  });
}

// Astro bundles this module once per page, so the listener is bound once.
bind();

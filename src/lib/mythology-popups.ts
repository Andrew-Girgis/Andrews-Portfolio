// Figure cards (#58). The hotspot follows the drawing's painted box, so the
// artwork itself is never wrapped or transformed (#48 split-transform handoff).

type Side = "inside" | "left" | "below" | "above" | "margin";
interface Box { top: number; left: number; width: number; height: number }

const GAP = 12;
const EDGE = 8;
const MIN_TARGET = 44;
// The narrowest card that still reads well in a desktop margin.
const MIN_CARD = 192;
// Desktop card widths in rem. A wider card is shorter; ties keep the first.
const WIDTHS = [17.5, 15, 20];
// Narrower cards, only when every width above covers the figure itself.
const NARROW = [13.5, 12];
// The ink grid: columns per drawing, and the viewport raster in px.
const COLS = 48;
const CELL = 4;
const STEP = 8;

const area = (a: Box, b: Box) => {
  const x = Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left);
  const y = Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top);
  return x > 0 && y > 0 ? x * y : 0;
};
const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), Math.max(min, max));
const rect = (selector: string) => {
  const node = document.querySelector(selector);
  if (!node) return null;
  const { top, left, width, height } = node.getBoundingClientRect();
  return width && height ? { top, left, width, height } : null;
};
// Gap between two boxes; 0 when they touch or overlap.
const distance = (a: Box, b: Box) => Math.hypot(
  Math.max(0, b.left - (a.left + a.width), a.left - (b.left + b.width)),
  Math.max(0, b.top - (a.top + a.height), a.top - (b.top + b.height)));

function init() {
  const trigger = document.querySelector<HTMLButtonElement>(".myth-trigger");
  const card = document.querySelector<HTMLElement>("#myth-card");
  const plate = document.querySelector<HTMLElement>(".margins .plate");
  const layer = trigger?.parentElement;
  if (!trigger || !card || !plate || !layer || !("showPopover" in card)) return;

  const fine = matchMedia("(hover: hover) and (pointer: fine)");
  let pinned = false;
  let openTimer = 0;
  let closeTimer = 0;
  let frame = 0;
  // After any close that hover did not cause (Escape, outside click, click),
  // hover stays off until the pointer really moves. Otherwise the uncovered
  // trigger gets a fresh pointerenter and reopens the card under a still cursor.
  let lastX = NaN;
  let lastY = NaN;
  let suppressHover = false;
  let suppressX = NaN;
  let suppressY = NaN;
  let closingByHover = false;

  const isOpen = () => card.matches(":popover-open");

  const drawingMatrix = () => {
    const transform = getComputedStyle(plate, "::before").transform;
    return new DOMMatrixReadOnly(transform === "none" ? undefined : transform);
  };
  // The painted figure is the plate box moved by its ::before transform.
  function figureBox(): Box {
    const box = plate.getBoundingClientRect();
    const matrix = drawingMatrix();
    return { top: box.top + matrix.f, left: box.left + matrix.e, width: box.width, height: box.height };
  }

  // A coarse 2-D ink grid of the drawing: the dark fraction of each cell, and
  // the densest cells (the body of the figure), which the card must not cover.
  interface Ink { url: string; rows: number; density: Float32Array; core: Uint8Array; ratio: number }
  let ink: Ink | null = null;
  let pending = "";
  function subjectUrl() {
    return getComputedStyle(plate, "::before").backgroundImage.match(/url\(["']?(.*?)["']?\)/)?.[1] || "";
  }
  async function measure(url: string): Promise<Ink> {
    const image = new Image();
    image.src = url;
    await image.decode();
    // Sample at up to 384 px wide: a coarser canvas blurs thin strokes and
    // misjudges which cells are dense.
    const w = Math.min(384, image.naturalWidth);
    const h = Math.max(1, Math.round(w * image.naturalHeight / image.naturalWidth));
    const rows = Math.max(1, Math.round(COLS * h / w));
    const canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    context.drawImage(image, 0, 0, w, h);
    const { data } = context.getImageData(0, 0, w, h);
    const lum = (x: number, y: number) => {
      const i = (y * w + x) * 4;
      return data[i + 3] < 128 ? 255 : .299 * data[i] + .587 * data[i + 1] + .114 * data[i + 2];
    };
    const paper = Math.max(lum(0, 0), lum(w - 1, 0), lum(0, h - 1), lum(w - 1, h - 1));
    const threshold = paper - 60;
    const density = new Float32Array(COLS * rows);
    const count = new Float32Array(COLS * rows);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = Math.min(rows - 1, Math.floor(y * rows / h)) * COLS + Math.min(COLS - 1, Math.floor(x * COLS / w));
      count[i]++;
      if (lum(x, y) < threshold) density[i]++;
    }
    for (let i = 0; i < density.length; i++) density[i] /= count[i] || 1;
    // The densest 30% of the inked cells (2% ink or more) are the figure itself.
    const inked = Array.from(density).filter(value => value >= .02).sort((a, b) => b - a);
    const cut = inked.length ? inked[Math.max(0, Math.ceil(inked.length * .3) - 1)] : Infinity;
    const core = new Uint8Array(density.length);
    density.forEach((value, i) => { core[i] = value > 0 && value >= cut ? 1 : 0; });
    return { url, rows, density, core, ratio: image.naturalWidth / image.naturalHeight };
  }
  function currentInk() {
    const url = subjectUrl();
    if (!url) return null;
    if (ink?.url === url) return ink;
    if (pending !== url) {
      pending = url;
      measure(url).then(result => { ink = result; update(); }).catch(() => {});
    }
    return null;
  }

  // The ink grid in viewport space, as summed-area tables, so any box costs O(1).
  function inkMap(vw: number, vh: number) {
    const gw = Math.ceil(vw / CELL);
    const gh = Math.ceil(vh / CELL);
    const cost = new Float32Array(gw * gh);
    const core = new Uint8Array(gw * gh);
    const paint = (box: Box, value: number, isCore: boolean) => {
      const x0 = Math.max(0, Math.floor(box.left / CELL));
      const x1 = Math.min(gw, Math.ceil((box.left + box.width) / CELL));
      const y0 = Math.max(0, Math.floor(box.top / CELL));
      const y1 = Math.min(gh, Math.ceil((box.top + box.height) / CELL));
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
        const i = y * gw + x;
        if (value > cost[i]) cost[i] = value;
        if (isCore) core[i] = 1;
      }
    };
    // The sun and the sky diagram are decoration: low-weight ink.
    for (const selector of [".margins .solar", ".margins .diagram"]) {
      const box = rect(selector);
      if (box) paint(box, .15, false);
    }
    const figure = figureBox();
    const grid = currentInk();
    let bounds: Box = figure;
    if (!grid) {
      // Until the drawing is measured, keep the card off the whole figure box.
      paint(figure, 1, false);
    } else {
      const mirrored = drawingMatrix().a < 0;
      const wide = grid.ratio > figure.width / figure.height;
      const cw = wide ? figure.width : figure.height * grid.ratio;
      const ch = wide ? figure.width / grid.ratio : figure.height;
      const cx = figure.left + (figure.width - cw) / 2;
      const cy = figure.top + (figure.height - ch) / 2;
      const sx = cw / COLS;
      const sy = ch / grid.rows;
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (let row = 0; row < grid.rows; row++) for (let col = 0; col < COLS; col++) {
        const i = row * COLS + col;
        if (!grid.density[i]) continue;
        const left = mirrored ? cx + cw - (col + 1) * sx : cx + col * sx;
        const top = cy + row * sy;
        paint({ left, top, width: sx, height: sy }, grid.density[i], Boolean(grid.core[i]));
        minX = Math.min(minX, left); maxX = Math.max(maxX, left + sx);
        minY = Math.min(minY, top); maxY = Math.max(maxY, top + sy);
      }
      if (minX < maxX) bounds = { left: minX, top: minY, width: maxX - minX, height: maxY - minY };
    }
    const sumCost = new Float64Array((gw + 1) * (gh + 1));
    const sumCore = new Int32Array((gw + 1) * (gh + 1));
    for (let y = 0; y < gh; y++) {
      let rowCost = 0, rowCore = 0;
      for (let x = 0; x < gw; x++) {
        rowCost += cost[y * gw + x];
        rowCore += core[y * gw + x];
        const i = (y + 1) * (gw + 1) + x + 1;
        sumCost[i] = sumCost[i - gw - 1] + rowCost;
        sumCore[i] = sumCore[i - gw - 1] + rowCore;
      }
    }
    // Every cell that the box touches counts, so the core rule stays strict.
    const query = (box: Box) => {
      const x0 = clamp(Math.floor(box.left / CELL), 0, gw);
      const x1 = clamp(Math.ceil((box.left + box.width) / CELL), 0, gw);
      const y0 = clamp(Math.floor(box.top / CELL), 0, gh);
      const y1 = clamp(Math.ceil((box.top + box.height) / CELL), 0, gh);
      const at = (table: Float64Array | Int32Array) => table[y1 * (gw + 1) + x1] - table[y0 * (gw + 1) + x1]
        - table[y1 * (gw + 1) + x0] + table[y0 * (gw + 1) + x0];
      const cells = CELL * CELL / (box.width * box.height);
      return { ink: at(sumCost) * cells, core: at(sumCore), dense: at(sumCore) * cells };
    };
    return { query, bounds };
  }

  // Desktop: search the margin beside the text column for the box with the
  // least ink, close to the figure. The text column opens only when the margin
  // has no room for the narrowest card.
  function marginSpot(top: number, bottom: number, vw: number, vh: number) {
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const column = rect("main.page");
    const marginLeft = column ? column.left + column.width + GAP : EDGE;
    const avail = vw - EDGE - marginLeft;
    const all = WIDTHS.map(value => Math.round(Math.min(value * rem, vw - 2 * EDGE)));
    let widths = all.filter(width => width <= avail);
    if (avail >= MIN_CARD && avail < Math.max(...all)) widths.push(Math.floor(avail));
    widths = [...new Set(widths)];
    const inMargin = widths.length > 0;
    if (!inMargin) widths = all;
    const minLeft = inMargin ? marginLeft : EDGE;
    const hard = [".page header h1", ".journal-chat .journal-input", ".summary-actions"].map(rect).filter(Boolean);
    const { query, bounds } = inkMap(vw, vh);

    let best = null as { box: Box; score: number; core: number } | null;
    const search = (sizes: number[]) => {
      for (const width of sizes) {
        card.style.width = `${width}px`;
        const natural = card.getBoundingClientRect().height;
        const height = Math.min(natural, bottom - top);
        // A card that must scroll is a last resort.
        const scroll = natural > bottom - top + .5 ? 200 : 0;
        const maxLeft = vw - EDGE - width;
        const xs: number[] = [];
        for (let left = maxLeft; left > minLeft; left -= STEP) xs.push(left);
        xs.push(Math.max(minLeft, Math.min(maxLeft, minLeft)));
        const ys: number[] = [];
        for (let y = top; y < bottom - height; y += STEP) ys.push(y);
        ys.push(bottom - height);
        for (const left of xs) for (const y of ys) {
          const box = { left, top: y, width, height };
          const blocked = hard.reduce((sum, obstacle) => sum + area(box, obstacle), 0);
          if (inMargin && blocked) continue;
          const cover = query(box);
          // Dense cells (the figure's body and face) weigh six times plain ink.
          const score = (cover.ink + 6 * cover.dense) * 1000 + distance(box, bounds) * .04 + scroll
            + (blocked ? 1e7 : 0) + (column && !inMargin ? area(box, column) / (width * height) * 400 : 0);
          if (!best || score < best.score - 1e-6) best = { box, score, core: cover.core };
        }
      }
    };
    search(widths);
    // Still over the figure: try narrower, taller cards before giving up.
    if (best?.core) search(NARROW.map(value => Math.round(value * rem)).filter(width => width >= MIN_CARD && width < Math.min(...widths)
      && (!inMargin || width <= avail)));
    return best?.box ?? null;
  }

  // Keep the hotspot off the controls above it and the text beside it.
  function placeTrigger() {
    const figure = figureBox();
    let { top, left, width, height } = figure;
    const tools = rect(".tools");
    if (tools && area(figure, tools)) {
      const bottom = top + height;
      top = Math.max(top, tools.top + tools.height + 2);
      height = bottom - top;
    }
    for (const selector of [".page header h1", ".page header > p", ".journal-chat .journal-input", ".summary-actions"]) {
      const obstacle = rect(selector);
      if (!obstacle || !area({ top, left, width, height }, obstacle)) continue;
      const right = left + width;
      left = Math.max(left, obstacle.left + obstacle.width + 4);
      width = right - left;
    }
    const usable = width >= MIN_TARGET && height >= MIN_TARGET && getComputedStyle(plate).display !== "none";
    trigger.hidden = !usable;
    if (!usable) return;
    const origin = layer.getBoundingClientRect();
    Object.assign(trigger.style, {
      top: `${top - origin.top}px`,
      left: `${left - origin.left}px`,
      width: `${width}px`,
      height: `${height}px`,
    });
  }

  // Every placement ends here, so no path can leave the viewport.
  function setPosition(left: number, cardTop: number, top: number, bottom: number) {
    const { width, height } = card.getBoundingClientRect();
    const vw = document.documentElement.clientWidth;
    card.style.left = `${clamp(left, EDGE, vw - EDGE - width)}px`;
    card.style.top = `${clamp(cardTop, top, bottom - height)}px`;
  }

  function placeCard() {
    if (!isOpen()) return;
    const anchor = trigger.getBoundingClientRect();
    const vw = document.documentElement.clientWidth;
    const vh = innerHeight;
    const tools = rect(".tools .editions") || rect(".tools");
    const nav = rect('nav[aria-label="Main"] a');
    const top = Math.max(EDGE, tools ? tools.top + tools.height + EDGE : EDGE);
    const bottom = Math.min(vh - EDGE, nav ? nav.top - EDGE : vh - EDGE);
    card.style.maxHeight = `${Math.max(120, bottom - top)}px`;
    card.style.width = "";
    if (vw > 860) {
      card.toggleAttribute("data-compact", true);
      const all = rect(".tools");
      const spot = marginSpot(Math.max(top, all ? all.top + all.height + EDGE : top), bottom, vw, vh);
      if (spot) {
        card.style.width = `${spot.width}px`;
        card.dataset.side = "margin";
        card.toggleAttribute("data-detached", true);
        card.style.setProperty("--caret", "0px");
        setPosition(spot.left, spot.top, top, bottom);
        return;
      }
      card.style.width = "";
    }
    card.toggleAttribute("data-compact", false);
    const { width, height } = card.getBoundingClientRect();
    const midX = anchor.left + anchor.width / 2;
    const midY = anchor.top + anchor.height / 2;
    const x = (left: number) => clamp(left, EDGE, vw - EDGE - width);
    const y = (value: number) => clamp(value, top, bottom - height);

    // Phones and tablets: the figure sits above the text. Hang the card on the
    // drawing like a museum label, or put it beside or below the figure.
    const insideTop = Math.min(anchor.bottom - GAP - height, bottom - height);
    // The header and the chat input must stay clear.
    const hard = [".page header h1", ".journal-chat .journal-input"].map(rect).filter(Boolean);
    const below = anchor.bottom + GAP;
    // Drop below a hard obstacle in the way rather than cover it; the caret then hides.
    const clear = hard.reduce((value, obstacle) =>
      area({ left: x(anchor.right - width), top: value, width, height }, obstacle)
        ? Math.max(value, obstacle.top + obstacle.height + GAP) : value, below);
    const options: { side: Side; box: Box; fits: boolean; detached?: boolean }[] = [
      { side: "below", box: { left: x(anchor.right - width), top: below, width, height },
        fits: below + height <= bottom },
      { side: "below", detached: true, box: { left: x(anchor.right - width), top: clear, width, height },
        fits: clear > below && clear + height <= bottom },
      { side: "inside", box: { left: anchor.right - GAP - width, top: insideTop, width, height },
        fits: anchor.width >= width + 2 * GAP && insideTop >= Math.max(top, anchor.top + GAP) },
      { side: "left", box: { left: anchor.left - GAP - width, top: y(midY - height / 2), width, height },
        fits: anchor.left - GAP - width >= EDGE },
      { side: "above", box: { left: x(anchor.right - width), top: anchor.top - GAP - height, width, height },
        fits: anchor.top - GAP - height >= top },
    ];
    const cost = ({ box, fits }: typeof options[number]) =>
      (fits ? 0 : 1e9) + hard.reduce((sum, obstacle) => sum + area(box, obstacle) * 4, 0);
    // Ties keep the earlier option.
    const best = options.reduce((a, b) => (cost(b) < cost(a) ? b : a));
    const box = best.fits ? best.box : { ...best.box, top: y(best.box.top), left: x(best.box.left) };

    card.dataset.side = best.side;
    card.toggleAttribute("data-detached", Boolean(best.detached));
    setPosition(box.left, box.top, top, bottom);
    // Point the caret at the figure, but keep it on the card's edge.
    const caret = best.side === "inside" || best.detached ? 0 : best.side === "left"
      ? clamp(midY - box.top, 18, height - 18)
      : clamp(midX - box.left, 18, width - 18);
    card.style.setProperty("--caret", `${caret}px`);
  }

  function update() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      placeTrigger();
      // Measure the drawing before the first open, so the card lands in place at once.
      currentInk();
      placeCard();
    });
  }

  function open() {
    clearTimeout(closeTimer);
    if (isOpen() || document.querySelector("#proofs:popover-open, dialog[open]")) return;
    card.showPopover();
  }
  function close() {
    clearTimeout(openTimer);
    if (isOpen()) card.hidePopover();
  }

  card.addEventListener("toggle", (event: ToggleEvent) => {
    const opened = event.newState === "open";
    trigger.setAttribute("aria-expanded", String(opened));
    trigger.toggleAttribute("data-open", opened);
    if (opened) placeCard();
    else pinned = false;
  });
  // beforetoggle runs before the card hides. The uncovered trigger gets its
  // pointerenter before the async toggle event, so the flag must be set here.
  card.addEventListener("beforetoggle", (event: ToggleEvent) => {
    if (event.newState !== "closed") return;
    if (!closingByHover) {
      suppressHover = true;
      suppressX = lastX;
      suppressY = lastY;
      clearTimeout(openTimer);
    }
    closingByHover = false;
  });

  // A click pins a card that hover opened, instead of closing it.
  trigger.addEventListener("click", event => {
    clearTimeout(openTimer);
    clearTimeout(closeTimer);
    if (isOpen() && !pinned) {
      event.preventDefault();
      pinned = true;
    } else if (!isOpen()) {
      pinned = true;
    }
  });

  // Hover intent, only for a fine pointer.
  const hoverIn = () => {
    if (!fine.matches || suppressHover) return;
    clearTimeout(closeTimer);
    if (!isOpen()) openTimer = window.setTimeout(() => suppressHover || open(), 220);
  };
  const hoverOut = () => {
    if (!fine.matches) return;
    clearTimeout(openTimer);
    if (!pinned) closeTimer = window.setTimeout(() => {
      closingByHover = isOpen();
      close();
    }, 280);
  };
  document.addEventListener("pointermove", event => {
    lastX = event.clientX;
    lastY = event.clientY;
    // Compare positions: Chromium can send hover updates without real movement.
    if (suppressHover && (lastX !== suppressX || lastY !== suppressY)) suppressHover = false;
  }, { passive: true });
  for (const node of [trigger, card]) {
    node.addEventListener("pointerenter", hoverIn);
    node.addEventListener("pointerleave", hoverOut);
  }

  // Escape closes the card first, before the chat or the edition menu sees it.
  window.addEventListener("keydown", event => {
    if (event.key !== "Escape" || !isOpen()) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const focused = document.activeElement;
    const returnFocus = focused === trigger || card.contains(focused) || focused === document.body;
    close();
    if (returnFocus) trigger.focus();
  }, { capture: true });

  new ResizeObserver(update).observe(plate);
  const header = document.querySelector(".page header");
  if (header) new ResizeObserver(update).observe(header);
  addEventListener("resize", update, { passive: true });
  addEventListener("scroll", () => isOpen() && update(), { passive: true });
  document.addEventListener("journal:edition", update);
  document.fonts?.ready.then(update);
  // The plate can be hidden for its first 350 ms while the entrance video arms.
  setTimeout(update, 400);
  update();
}

init();

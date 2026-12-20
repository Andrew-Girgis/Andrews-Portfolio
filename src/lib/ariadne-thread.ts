// Fractions of the engraved centreline, measured from the centre outwards.
const hook = .0115125;
const hairpins = [.09899, .1496334, .5957659, .8084681];
const takeUp = 140;
const trace = 2200;
const emerge = takeUp + trace + 60;
const stitchTime = 180;

function distance(t: number) {
  const at = hook + (1 - hook) * t;
  // Ease locally through each turn, returning to full speed on the long arcs.
  for (const turn of hairpins) {
    const delta = at - turn;
    const weight = 1 - Math.abs(delta) / .024;
    if (weight > 0) return at - .62 * delta * weight ** 2;
  }
  return at;
}

// Each hand has one cubic. Move only its controls towards the taut chord.
function prepareTail(path: SVGPathElement) {
  const rest = path.getAttribute("d")!;
  const [x,y,a,b,c,d,u,v] = rest.match(/-?[\d.]+/g)!.map(Number);
  return (pull: number) => {
    const p = a + (x + (u - x) / 3 - a) * pull;
    const q = b + (y + (v - y) / 3 - b) * pull;
    const r = c + (u + (x - u) / 3 - c) * pull;
    const s = d + (v + (y - v) / 3 - d) * pull;
    path.setAttribute("d", pull ? `M${x} ${y} C${p} ${q} ${r} ${s} ${u} ${v}` : rest);
  };
}

function bind() {
  const print = document.querySelector<HTMLElement>(".thread-print");
  const route = print?.querySelector<SVGPathElement>(".thread-route");
  const status = document.querySelector<HTMLElement>(".thread-status");
  const links = Array.from(document.querySelectorAll<HTMLAnchorElement>('nav[aria-label="Main"] a[data-shortcut]'));
  if (!print || !route || !status || !links.length) return;

  const tails = Array.from(document.querySelectorAll<SVGPathElement>(".tail-silk"), prepareTail);
  const stitches = links.map(link => link.querySelector<SVGPathElement>(".stitch-silk")!);
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const fine = matchMedia("(any-hover: hover) and (any-pointer: fine)");
  let phase: "still" | "drawing" | "laid" = "still";
  let frame = 0;
  let committed = -1;
  let sewn = -1;
  let length = 0;

  // The most recent live preview wins. The underlying pull proceeds independently.
  const previews = new Map<"hover" | "focus", number>();
  function paint() {
    const preview = Array.from(previews.values()).at(-1);
    const target = preview ?? sewn;
    const progress = preview === undefined ? length : 1;
    links.forEach((link, i) => {
      link.toggleAttribute("data-stitched", i === target && progress > 0);
      if (i === target) stitches[i].style.strokeDashoffset = String(1 - progress);
    });
  }

  function preview(kind: "hover" | "focus", index: number, enter: boolean) {
    if (!enter && previews.get(kind) !== index) return;
    previews.delete(kind);
    if (enter) previews.set(kind, index);
    paint();
  }

  links.forEach((link, i) => {
    link.addEventListener("pointerenter", event => {
      if (fine.matches && event.pointerType !== "touch") preview("hover", i, true);
    });
    link.addEventListener("pointerleave", () => preview("hover", i, false));
    link.addEventListener("focus", () => preview("focus", i, true));
    link.addEventListener("blur", () => preview("focus", i, false));
  });

  function settle() {
    cancelAnimationFrame(frame);
    frame = 0;
    if (phase === "still" && !reduce.matches && committed === -1) return;
    phase = "laid";
    route.style.strokeDashoffset = "0";
    tails.forEach(flex => flex(0));
    status.removeAttribute("data-drawing");
    sewn = committed;
    length = 1;
    paint();
  }

  function pull() {
    const previous = committed;
    committed = (committed + 1) % links.length;
    const word = links[committed].querySelector(".thread-word")!.textContent.trim();
    status.textContent = `Thread to ${word}`;
    if (frame || reduce.matches || document.hidden) return settle();

    const first = phase === "still";
    if (first) {
      phase = "drawing";
      status.setAttribute("data-drawing", "");
    }
    const start = performance.now();
    let slack = first;
    function tick(now: number) {
      const elapsed = Math.max(0, now - start);
      if (first) {
        // Take up slack, then let the short strand relax without an oscillation.
        if (slack) {
          const tension = elapsed < takeUp
            ? Math.sin(Math.PI / 2 * elapsed / takeUp)
            : Math.max(0, 1 - (elapsed - takeUp) / 550) ** 3;
          tails.forEach(flex => flex(.82 * tension));
          slack = elapsed < takeUp + 550;
        }
        if (elapsed >= takeUp) {
          route.style.strokeDashoffset = String(1 - distance(Math.min(1, (elapsed - takeUp) / trace)));
        }
      }
      const t = (elapsed - (first ? emerge : 0)) / stitchTime;
      if (t >= 1) return settle();
      if (t >= 0) {
        status.removeAttribute("data-drawing");
        const withdraw = !first && t < .4;
        sewn = withdraw ? previous : committed;
        length = first ? t : withdraw ? 1 - t / .4 : (t - .4) / .6;
        paint();
      }
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
  }

  reduce.addEventListener("change", settle);
  document.addEventListener("visibilitychange", () => { if (document.hidden) settle(); });
  window.addEventListener("pagehide", () => {
    previews.clear();
    settle();
    paint();
  });
  if (reduce.matches) settle();

  // Upgrade the server print last. A failed module leaves a caption, not a dead control.
  const button = document.createElement("button");
  button.type = "button";
  button.className = print.className;
  button.setAttribute("aria-describedby", "thread-help");
  button.addEventListener("click", pull);
  const caption = print.querySelector(".thread-caption")!;
  caption.textContent = "Follow the thread";
  button.append(print.querySelector("svg"), caption);
  print.replaceWith(button);
}

bind();

// Interactive Stipple Animation Playground controller.
// Drives all visible variant cards from one shared GSAP clock with scrubbing, slow-mo, loop, and focus mode.

import gsap from "gsap";
import { mountVariant, type PlaygroundInstance } from "./engine";
import { VARIANTS } from "./variants";
import type { PlaygroundFigure, StippleVariant } from "./types";

interface MountedCard {
  variant: StippleVariant;
  card: HTMLElement;
  instance: PlaygroundInstance;
}

const root = document.documentElement;
const grid = document.querySelector<HTMLElement>(".pg-grid")!;
const figButtons = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-pg-figure]"));
const speedButtons = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-pg-speed]"));
const playBtn = document.querySelector<HTMLButtonElement>("[data-pg-play]")!;
const replayBtn = document.querySelector<HTMLButtonElement>("[data-pg-replay]")!;
const loopBtn = document.querySelector<HTMLButtonElement>("[data-pg-loop]")!;
const dissolveBtn = document.querySelector<HTMLButtonElement>("[data-pg-dissolve]")!;
const themeBtn = document.querySelector<HTMLButtonElement>("[data-pg-theme]")!;
const viewBtn = document.querySelector<HTMLButtonElement>("[data-pg-view]")!;
const scrubber = document.querySelector<HTMLInputElement>("[data-pg-scrub]")!;
const timeLabel = document.querySelector<HTMLElement>("[data-pg-time]")!;

const params = new URLSearchParams(location.search);
let figure: PlaygroundFigure = params.get("figure") === "sisyphus" ? "sisyphus" : "odysseus";
let focusedId: string | null = params.get("focus") || null;
let playing = true;
let loop = true;
let dissolve = true;
let speed = 1;
let currentT = 0;
const DURATION = 3.2;

let mounted: MountedCard[] = [];
let mountGen = 0;
let tween: gsap.core.Tween | null = null;
const clock = { t: 0 };

function syncUrl() {
  const url = new URL(location.href);
  url.searchParams.set("figure", figure);
  if (focusedId) url.searchParams.set("focus", focusedId);
  else url.searchParams.delete("focus");
  history.replaceState(history.state, "", url);
}

function renderAll(t: number) {
  currentT = t;
  scrubber.value = String(t);
  timeLabel.textContent = `${t.toFixed(2)}s / ${DURATION.toFixed(2)}s`;
  for (const item of mounted) {
    if (!item.instance.error) {
      item.instance.render(t, dissolve);
    }
  }
}

function stopClock() {
  if (tween) {
    tween.kill();
    tween = null;
  }
}

function startClock(fromT = currentT) {
  stopClock();
  const startAt = fromT >= DURATION - 0.01 ? 0 : fromT;
  clock.t = startAt;
  playing = true;
  playBtn.textContent = "Pause";
  playBtn.setAttribute("aria-pressed", "true");

  const remaining = Math.max(0.01, DURATION - startAt);
  tween = gsap.to(clock, {
    t: DURATION,
    duration: remaining / speed,
    ease: "none",
    onUpdate() {
      renderAll(clock.t);
    },
    onComplete() {
      renderAll(DURATION);
      if (loop && playing) {
        tween = gsap.delayedCall(0.45, () => {
          if (playing) startClock(0);
        });
      } else {
        playing = false;
        playBtn.textContent = "Play";
        playBtn.setAttribute("aria-pressed", "false");
        tween = null;
      }
    },
  });
}

function pauseClock() {
  playing = false;
  stopClock();
  playBtn.textContent = "Play";
  playBtn.setAttribute("aria-pressed", "false");
}

function updateFocusLayout() {
  grid.dataset.layout = focusedId ? "focus" : "grid";
  viewBtn.textContent = focusedId ? "Grid view" : "Focus view";
  viewBtn.setAttribute("aria-pressed", String(!!focusedId));
  for (const item of mounted) {
    const isFocused = !focusedId || item.variant.id === focusedId;
    item.card.hidden = !isFocused;
    item.card.dataset.focused = String(item.variant.id === focusedId);
  }
  requestAnimationFrame(() => {
    for (const item of mounted) {
      if (!item.card.hidden) item.instance.resize();
    }
    renderAll(currentT);
  });
}

async function loadFigure(next: PlaygroundFigure) {
  const gen = ++mountGen;
  figure = next;
  const list = VARIANTS[figure];
  if (focusedId && !list.some(v => v.id === focusedId)) focusedId = null;
  syncUrl();

  for (const btn of figButtons) {
    btn.setAttribute("aria-pressed", String(btn.dataset.pgFigure === figure));
  }

  stopClock();
  for (const item of mounted) item.instance.destroy();
  mounted = [];
  grid.innerHTML = "";

  const created: MountedCard[] = [];
  for (const variant of list) {
    const card = document.createElement("article");
    card.className = "pg-card";
    card.innerHTML = `
      <div class="pg-stage" style="--still:url('/sketches/stipple/${figure}.webp')" role="button" tabindex="0" aria-label="Focus ${variant.title}"></div>
      <div class="pg-meta">
        <div class="pg-head">
          <h2>${variant.title}</h2>
          <span class="pg-badge">${variant.author}</span>
        </div>
        <p class="pg-sub">${variant.subtitle}</p>
        <p class="pg-stats">${variant.fxCount > 0 ? `+${variant.fxCount.toLocaleString()} stipple FX dots` : "Base drawing dots only"}</p>
      </div>
    `;
    const stage = card.querySelector<HTMLElement>(".pg-stage")!;
    const toggleFocus = () => {
      focusedId = focusedId === variant.id ? null : variant.id;
      syncUrl();
      updateFocusLayout();
    };
    stage.addEventListener("click", toggleFocus);
    stage.addEventListener("keydown", ev => {
      if (ev.key === "Enter" || ev.key === " ") {
        ev.preventDefault();
        toggleFocus();
      }
    });
    grid.append(card);

    const instance = await mountVariant(stage, variant);
    if (gen !== mountGen) {
      instance.destroy();
      return;
    }
    if (instance.error) {
      const errEl = document.createElement("pre");
      errEl.className = "pg-err";
      errEl.textContent = instance.error;
      stage.append(errEl);
    }
    created.push({ variant, card, instance });
  }

  mounted = created;
  updateFocusLayout();
  startClock(0);
}

for (const btn of figButtons) {
  btn.addEventListener("click", () => {
    const target = btn.dataset.pgFigure as PlaygroundFigure;
    if (target && target !== figure) {
      focusedId = null;
      void loadFigure(target);
    }
  });
}

for (const btn of speedButtons) {
  btn.addEventListener("click", () => {
    const next = Number(btn.dataset.pgSpeed) || 1;
    speed = next;
    for (const b of speedButtons) {
      b.setAttribute("aria-pressed", String(b === btn));
    }
    if (playing) startClock(currentT);
  });
}

playBtn.addEventListener("click", () => {
  if (playing) pauseClock();
  else startClock(currentT);
});

replayBtn.addEventListener("click", () => startClock(0));

loopBtn.addEventListener("click", () => {
  loop = !loop;
  loopBtn.setAttribute("aria-pressed", String(loop));
  loopBtn.textContent = loop ? "Loop: On" : "Loop: Off";
});

dissolveBtn.addEventListener("click", () => {
  dissolve = !dissolve;
  dissolveBtn.setAttribute("aria-pressed", String(dissolve));
  dissolveBtn.textContent = dissolve ? "Live + dissolve" : "Live only";
  renderAll(currentT);
});

themeBtn.addEventListener("click", () => {
  const next = root.dataset.mode === "dark" ? "light" : "dark";
  root.dataset.mode = next;
  themeBtn.textContent = next === "dark" ? "Light mode" : "Dark mode";
  try {
    localStorage.setItem("theme", next);
  } catch {
    // Ignore storage access errors.
  }
});

viewBtn.addEventListener("click", () => {
  if (focusedId) focusedId = null;
  else if (mounted.length) focusedId = mounted[0].variant.id;
  syncUrl();
  updateFocusLayout();
});

scrubber.addEventListener("input", () => {
  pauseClock();
  renderAll(Number(scrubber.value) || 0);
});

let resizeTimer = 0;
window.addEventListener("resize", () => {
  if (resizeTimer) cancelAnimationFrame(resizeTimer);
  resizeTimer = requestAnimationFrame(() => {
    resizeTimer = 0;
    for (const item of mounted) item.instance.resize();
    renderAll(currentT);
  });
});

window.addEventListener("keydown", ev => {
  if (ev.target instanceof HTMLInputElement) return;
  if (ev.code === "Space") {
    ev.preventDefault();
    if (playing) pauseClock();
    else startClock(currentT);
  } else if (ev.key === "r" || ev.key === "R") {
    startClock(0);
  } else if (ev.key === "Escape" && focusedId) {
    focusedId = null;
    syncUrl();
    updateFocusLayout();
  }
});

// Initialize mode from saved theme (default dark for dramatic stipple contrast)
try {
  const saved = localStorage.getItem("theme");
  root.dataset.mode = saved === "light" ? "light" : "dark";
} catch {
  root.dataset.mode = "dark";
}
themeBtn.textContent = root.dataset.mode === "dark" ? "Light mode" : "Dark mode";

void loadFigure(figure);

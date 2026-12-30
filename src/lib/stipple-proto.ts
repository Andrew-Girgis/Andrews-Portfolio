// GSAP motion controller and 3-way A/B prototype switcher for all four Stippling pages
// (Icarus + Sphere, Odysseus + Moon, Prometheus + Sun, Sisyphus + Orbit).
// Coordinates Canvas 2D diagrams + WebGL figures with the existing video player.

import gsap from "gsap";
import {
  createDiagramRenderer,
  DIAGRAM_DURATION,
  isStippleDiagram,
  loadDiagramData,
  type LiveDiagramRenderer,
} from "./stipple-diagram";
import {
  createFigureRenderer,
  FIGURE_DISSOLVE_DURATION,
  FIGURE_DISSOLVE_START,
  FIGURE_DURATION,
  isStippleFigure,
  loadFigureData,
  type LiveFigureRenderer,
} from "./stipple-figure";
import type { MarginVideoHooks, VideoController } from "./diagram-video";

export type ProtoMode = "video" | "live" | "dissolve";

const STORAGE_KEY = "stipple-proto";

function parseInitialMode(): ProtoMode {
  const raw = new URLSearchParams(location.search).get("proto");
  if (raw === "video" || raw === "live" || raw === "dissolve") return raw;
  try {
    const saved = sessionStorage.getItem(STORAGE_KEY);
    if (saved === "video" || saved === "live" || saved === "dissolve") return saved;
  } catch {
    // Ignore storage access errors in private contexts.
  }
  return "dissolve";
}

function persistMode(mode: ProtoMode) {
  try {
    sessionStorage.setItem(STORAGE_KEY, mode);
  } catch {
    // Ignore storage access errors.
  }
  const url = new URL(location.href);
  url.searchParams.set("proto", mode);
  history.replaceState(history.state, "", url);
}

export function createStippleProto(
  plateEl: HTMLElement | null,
  diagramEl: HTMLElement | null,
): MarginVideoHooks {
  const motion = matchMedia("(prefers-reduced-motion: no-preference)");
  const wide = matchMedia("(width > 540px)");

  const figureName = isStippleFigure(plateEl?.dataset.figure) ? plateEl.dataset.figure : null;
  const diagramName = isStippleDiagram(diagramEl?.dataset.diagram) ? diagramEl.dataset.diagram : null;

  let mode: ProtoMode = parseInitialMode();
  let videoCtrl: VideoController | null = null;
  let figure: LiveFigureRenderer | null = null;
  let diagram: LiveDiagramRenderer | null = null;
  let timeline: gsap.core.Timeline | null = null;
  let runId = 0;
  let webglFailed = false;
  let lastT = 0;
  let settled = false;
  let resizeFrame = 0;

  function isStipple(): boolean {
    return document.documentElement.dataset.art === "stipple" && (!!figureName || !!diagramName);
  }

  function handlesPlayback(): boolean {
    return isStipple() && mode !== "video";
  }

  function killTimeline() {
    if (timeline) {
      timeline.kill();
      timeline = null;
    }
  }

  function clearPlayingAttrs() {
    if (plateEl) delete plateEl.dataset.playing;
    if (diagramEl) delete diagramEl.dataset.playing;
  }

  function destroyRenderers() {
    if (figure) {
      figure.destroy();
      figure = null;
    }
    if (diagram) {
      diagram.destroy();
      diagram = null;
    }
    clearPlayingAttrs();
    settled = false;
  }

  function handleWebGLFailure() {
    webglFailed = true;
    if (figure) {
      figure.destroy();
      figure = null;
    }
    if (plateEl) delete plateEl.dataset.playing;
    delete document.documentElement.dataset.plateUntil;
    // Never fall back to MP4: static WebP (::before) is revealed immediately.
  }

  function stop(preserveHold = false) {
    runId++;
    killTimeline();
    destroyRenderers();
    if (!preserveHold) delete document.documentElement.dataset.plateUntil;
  }

  async function play(initial = false) {
    const myRun = ++runId;
    const deadline = initial ? (Number(document.documentElement.dataset.plateUntil) || 0) : 0;
    killTimeline();
    settled = false;

    if (!handlesPlayback() || !motion.matches) {
      destroyRenderers();
      if (!(initial && deadline > performance.now())) delete document.documentElement.dataset.plateUntil;
      return;
    }

    if (initial && document.hidden) {
      delete document.documentElement.dataset.plateUntil;
      return;
    }

    let wantFigure =
      !!plateEl &&
      !!figureName &&
      !webglFailed &&
      (!initial || !deadline || performance.now() < deadline);
    const wantDiagram = !!diagramEl && !!diagramName && wide.matches;

    if (!wantDiagram && diagram) {
      diagram.destroy();
      diagram = null;
      if (diagramEl) delete diagramEl.dataset.playing;
    }

    if (!wantFigure && !wantDiagram) {
      if (!initial || !deadline) delete document.documentElement.dataset.plateUntil;
      return;
    }

    const [figureData, diagramData] = await Promise.all([
      wantFigure && figureName ? loadFigureData(figureName).catch(() => null) : Promise.resolve(null),
      wantDiagram && diagramName ? loadDiagramData(diagramName).catch(() => null) : Promise.resolve(null),
    ]);

    if (myRun !== runId || !handlesPlayback() || !motion.matches) return;

    if (wantFigure && initial && deadline) {
      if (!document.documentElement.dataset.plateUntil || performance.now() >= deadline) {
        wantFigure = false;
      }
    }

    if (!figureData) wantFigure = false;
    const useDiagram = wantDiagram && !!diagramData && wide.matches;

    if (wantFigure && plateEl && figureData) {
      if (!figure) {
        figure = createFigureRenderer(plateEl, figureData, handleWebGLFailure);
        if (!figure) {
          handleWebGLFailure();
          wantFigure = false;
        }
      }
    } else if (figure) {
      figure.setVisible(false);
      if (plateEl) delete plateEl.dataset.playing;
    }

    if (useDiagram && diagramEl && diagramData) {
      if (!diagram) {
        diagram = createDiagramRenderer(diagramEl, diagramData);
      }
    } else if (diagram) {
      diagram.setVisible(false);
      if (diagramEl) delete diagramEl.dataset.playing;
    }

    const activeFigure = wantFigure ? figure : null;
    const activeDiagram = useDiagram ? diagram : null;

    if (deadline) delete document.documentElement.dataset.plateUntil;
    if (!activeFigure && !activeDiagram) return;

    if (activeFigure && plateEl) {
      activeFigure.resize();
      activeFigure.setOpacity(1);
      activeFigure.setVisible(true);
      if (!activeFigure.render(0)) {
        handleWebGLFailure();
      } else {
        plateEl.dataset.playing = "";
      }
    }
    if (activeDiagram && diagramEl) {
      activeDiagram.resize();
      activeDiagram.setOpacity(1);
      activeDiagram.setVisible(true);
      activeDiagram.render(0);
      diagramEl.dataset.playing = "";
    }

    const liveFigure = !webglFailed ? activeFigure : null;
    if (!liveFigure && !activeDiagram) return;

    if (!document.hidden && gsap.globalTimeline.paused()) {
      gsap.globalTimeline.resume();
    }

    const currentMode = mode;
    const dissolve = currentMode === "dissolve";
    const totalDuration = dissolve
      ? (liveFigure ? FIGURE_DISSOLVE_START + FIGURE_DISSOLVE_DURATION : DIAGRAM_DURATION + 0.25)
      : (liveFigure ? FIGURE_DURATION : DIAGRAM_DURATION);

    const clock = { t: 0 };
    lastT = 0;
    let diagramDone = !activeDiagram;

    const tl = gsap.timeline({
      paused: document.hidden,
      onComplete() {
        if (myRun !== runId) return;
        timeline = null;
        settled = true;
        if (dissolve) {
          if (liveFigure) {
            liveFigure.setOpacity(0);
            liveFigure.setVisible(false);
          }
          if (activeDiagram) {
            activeDiagram.setOpacity(0);
            activeDiagram.setVisible(false);
          }
          clearPlayingAttrs();
        } else {
          if (activeDiagram && !diagramDone) {
            activeDiagram.render(DIAGRAM_DURATION);
            diagramDone = true;
          }
          if (liveFigure && !webglFailed) {
            liveFigure.render(FIGURE_DURATION);
          }
        }
      },
    });

    tl.to(
      clock,
      {
        t: totalDuration,
        duration: totalDuration,
        ease: "none",
        onUpdate() {
          if (myRun !== runId) return;
          lastT = clock.t;
          if (activeDiagram && !diagramDone) {
            activeDiagram.render(Math.min(clock.t, DIAGRAM_DURATION));
            if (clock.t >= DIAGRAM_DURATION) diagramDone = true;
          }
          if (liveFigure && !webglFailed) {
            liveFigure.render(clock.t);
          }
        },
      },
      0,
    );

    if (dissolve) {
      if (liveFigure) {
        tl.to(
          liveFigure.canvas,
          { opacity: 0, duration: FIGURE_DISSOLVE_DURATION, ease: "sine.inOut" },
          FIGURE_DISSOLVE_START,
        );
      }
      if (activeDiagram) {
        tl.to(
          activeDiagram.canvas,
          { opacity: 0, duration: 0.25, ease: "sine.inOut" },
          DIAGRAM_DURATION,
        );
      }
    }

    timeline = tl;
  }

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      timeline?.pause();
    } else if (handlesPlayback()) {
      if (timeline) {
        if (gsap.globalTimeline.paused()) gsap.globalTimeline.resume();
        timeline.resume();
      } else if (settled && mode === "live") {
        if (figure && !webglFailed) figure.render(FIGURE_DURATION);
        if (diagram && wide.matches) diagram.render(DIAGRAM_DURATION);
      }
    }
  });

  window.addEventListener("resize", () => {
    if (!handlesPlayback()) return;
    if (resizeFrame) cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(() => {
      resizeFrame = 0;
      if (!handlesPlayback()) return;
      if (figure && !webglFailed) {
        figure.resize();
        if (timeline) figure.render(lastT);
        else if (settled && mode === "live") figure.render(FIGURE_DURATION);
      }
      if (diagram && wide.matches) {
        diagram.resize();
        if (timeline) diagram.render(Math.min(lastT, DIAGRAM_DURATION));
        else if (settled && mode === "live") diagram.render(DIAGRAM_DURATION);
      }
    });
  });

  wide.addEventListener("change", () => {
    if (!wide.matches && diagram) {
      diagram.destroy();
      diagram = null;
      if (diagramEl) delete diagramEl.dataset.playing;
    }
  });

  motion.addEventListener("change", () => {
    if (!motion.matches) stop();
  });

  window.addEventListener("pagehide", () => stop());

  // Build the bottom-left journal-styled A/B switcher pill (visible only in Stippling).
  const pill = document.createElement("div");
  pill.className = "stipple-proto-pill";
  pill.setAttribute("role", "group");
  pill.setAttribute("aria-label", "Stippling animation mode");

  const options: { id: ProtoMode; label: string }[] = [
    { id: "video", label: "Video" },
    { id: "live", label: "Live" },
    { id: "dissolve", label: "Live + dissolve" },
  ];

  const modeButtons = new Map<ProtoMode, HTMLButtonElement>();
  for (const opt of options) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.dataset.proto = opt.id;
    btn.textContent = opt.label;
    btn.setAttribute("aria-pressed", String(opt.id === mode));
    btn.addEventListener("click", () => selectMode(opt.id));
    modeButtons.set(opt.id, btn);
    pill.append(btn);
  }

  const sep = document.createElement("span");
  sep.className = "stipple-proto-sep";
  sep.setAttribute("aria-hidden", "true");
  pill.append(sep);

  const replayBtn = document.createElement("button");
  replayBtn.type = "button";
  replayBtn.className = "stipple-proto-replay";
  replayBtn.setAttribute("aria-label", "Replay Stippling animation");
  replayBtn.title = "Replay";
  replayBtn.innerHTML =
    `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 10a8 8 0 1 1 .6 6M4 4.5V10h5.5"/></svg><span>Replay</span>`;
  replayBtn.addEventListener("click", () => {
    if (!isStipple() || !motion.matches) return;
    if (mode === "video") {
      videoCtrl?.playVideo();
    } else {
      void play(false);
    }
  });
  pill.append(replayBtn);

  function syncButtons() {
    for (const [id, btn] of modeButtons) {
      btn.setAttribute("aria-pressed", String(id === mode));
    }
  }

  function selectMode(next: ProtoMode) {
    mode = next;
    syncButtons();
    persistMode(next);
    if (!isStipple()) return;
    if (next === "video") {
      stop(false);
      videoCtrl?.playVideo();
    } else {
      videoCtrl?.stopVideo(false);
      void play(false);
    }
  }

  document.body.append(pill);

  return {
    handlesPlayback,
    play,
    stop,
    bindVideoController(controller: VideoController) {
      videoCtrl = controller;
    },
  };
}

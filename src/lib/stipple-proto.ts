// GSAP motion controller for all four live Stippling pages
// (Icarus + Sphere, Odysseus + Moon, Prometheus + Sun, Sisyphus + Orbit).
// Drives Canvas 2D diagrams + WebGL figures on one timeline, then crossfades to static WebP.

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
  isStippleFigure,
  loadFigureData,
  type LiveFigureRenderer,
} from "./stipple-figure";
import type { MarginVideoHooks } from "./diagram-video";

function capitalize(name: string): string {
  return name ? name[0].toUpperCase() + name.slice(1) : "";
}

export function createStippleProto(
  plateEl: HTMLElement | null,
  diagramEl: HTMLElement | null,
): MarginVideoHooks {
  const motion = matchMedia("(prefers-reduced-motion: no-preference)");
  const wide = matchMedia("(width > 540px)");

  const figureName = isStippleFigure(plateEl?.dataset.figure) ? plateEl.dataset.figure : null;
  const diagramName = isStippleDiagram(diagramEl?.dataset.diagram) ? diagramEl.dataset.diagram : null;

  let figure: LiveFigureRenderer | null = null;
  let diagram: LiveDiagramRenderer | null = null;
  let timeline: gsap.core.Timeline | null = null;
  let runId = 0;
  let webglFailed = false;
  let lastT = 0;
  let resizeFrame = 0;

  function handlesPlayback(): boolean {
    return document.documentElement.dataset.art === "stipple" && (!!figureName || !!diagramName);
  }

  function replayLabels(): string[] {
    const labels: string[] = [];
    if (plateEl && figureName && !webglFailed) labels.push(capitalize(figureName));
    if (diagramEl && diagramName && wide.matches) labels.push(diagramName);
    return labels;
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
  }

  function handleWebGLFailure() {
    webglFailed = true;
    if (figure) {
      figure.destroy();
      figure = null;
    }
    if (plateEl) delete plateEl.dataset.playing;
    delete document.documentElement.dataset.plateUntil;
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

    const totalDuration = liveFigure
      ? FIGURE_DISSOLVE_START + FIGURE_DISSOLVE_DURATION
      : DIAGRAM_DURATION + 0.25;

    const clock = { t: 0 };
    lastT = 0;
    let diagramDone = !activeDiagram;

    const tl = gsap.timeline({
      paused: document.hidden,
      onComplete() {
        if (myRun !== runId) return;
        timeline = null;
        if (liveFigure) {
          liveFigure.setOpacity(0);
          liveFigure.setVisible(false);
        }
        if (activeDiagram) {
          activeDiagram.setOpacity(0);
          activeDiagram.setVisible(false);
        }
        clearPlayingAttrs();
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

    timeline = tl;
  }

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      timeline?.pause();
    } else if (handlesPlayback() && timeline) {
      if (gsap.globalTimeline.paused()) gsap.globalTimeline.resume();
      timeline.resume();
    }
  });

  window.addEventListener("resize", () => {
    if (!handlesPlayback() || !timeline) return;
    if (resizeFrame) cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(() => {
      resizeFrame = 0;
      if (!handlesPlayback() || !timeline) return;
      if (figure && !webglFailed) {
        figure.resize();
        figure.render(lastT);
      }
      if (diagram && wide.matches) {
        diagram.resize();
        diagram.render(Math.min(lastT, DIAGRAM_DURATION));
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

  return {
    handlesPlayback,
    replayLabels,
    play,
    stop,
  };
}

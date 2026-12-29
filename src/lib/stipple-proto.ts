// Home-only GSAP motion controller and 3-way A/B prototype switcher for Stippling.
// Coordinates Canvas 2D Sphere + WebGL Icarus with the existing video player.

import gsap from "gsap";
import {
  createSphereRenderer,
  loadSphereData,
  SPHERE_DURATION,
  type LiveSphereRenderer,
} from "./stipple-diagram";
import {
  createIcarusRenderer,
  ICARUS_DISSOLVE_DURATION,
  ICARUS_DISSOLVE_START,
  ICARUS_DURATION,
  loadIcarusData,
  type LiveIcarusRenderer,
} from "./stipple-figure";
import type { MarginVideoHooks, VideoController } from "./diagram-video";

export type ProtoMode = "video" | "live" | "dissolve";

function parseInitialMode(): ProtoMode {
  const raw = new URLSearchParams(location.search).get("proto");
  if (raw === "video" || raw === "live" || raw === "dissolve") return raw;
  return "dissolve";
}

function updateUrlMode(mode: ProtoMode) {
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

  let mode: ProtoMode = parseInitialMode();
  let videoCtrl: VideoController | null = null;
  let icarus: LiveIcarusRenderer | null = null;
  let sphere: LiveSphereRenderer | null = null;
  let timeline: gsap.core.Timeline | null = null;
  let runId = 0;
  let webglFailed = false;
  let lastT = 0;
  let settled = false;
  let resizeFrame = 0;

  function isStipple(): boolean {
    return document.documentElement.dataset.art === "stipple";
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
    if (icarus) {
      icarus.destroy();
      icarus = null;
    }
    if (sphere) {
      sphere.destroy();
      sphere = null;
    }
    clearPlayingAttrs();
    settled = false;
  }

  function handleWebGLFailure() {
    webglFailed = true;
    if (icarus) {
      icarus.destroy();
      icarus = null;
    }
    if (plateEl) delete plateEl.dataset.playing;
    delete document.documentElement.dataset.plateUntil;
    // Never fall back to MP4: static icarus.webp (::before) is revealed immediately.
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
      if (!preserveHoldCheck(initial, deadline)) delete document.documentElement.dataset.plateUntil;
      return;
    }

    if (initial && document.hidden) {
      delete document.documentElement.dataset.plateUntil;
      return;
    }

    let wantIcarus =
      !!plateEl &&
      !webglFailed &&
      (!initial || !deadline || performance.now() < deadline);
    const wantSphere = !!diagramEl && wide.matches;

    if (!wantSphere && sphere) {
      sphere.destroy();
      sphere = null;
      if (diagramEl) delete diagramEl.dataset.playing;
    }

    if (!wantIcarus && !wantSphere) {
      if (!initial || !deadline) delete document.documentElement.dataset.plateUntil;
      return;
    }

    // Fetch dot payloads in parallel; cached after first load.
    const [icarusData, sphereData] = await Promise.all([
      wantIcarus ? loadIcarusData().catch(() => null) : Promise.resolve(null),
      wantSphere ? loadSphereData().catch(() => null) : Promise.resolve(null),
    ]);

    if (myRun !== runId || !handlesPlayback() || !motion.matches) return;

    // Respect the 350ms initial hold: if the deadline expired while fetching, keep static icarus.webp.
    if (wantIcarus && initial && deadline) {
      if (!document.documentElement.dataset.plateUntil || performance.now() >= deadline) {
        wantIcarus = false;
      }
    }

    if (!icarusData) wantIcarus = false;
    const useSphere = wantSphere && !!sphereData && wide.matches;

    if (wantIcarus && plateEl && icarusData) {
      if (!icarus) {
        icarus = createIcarusRenderer(plateEl, icarusData, handleWebGLFailure);
        if (!icarus) {
          handleWebGLFailure();
          wantIcarus = false;
        }
      }
    } else if (icarus) {
      icarus.setVisible(false);
      if (plateEl) delete plateEl.dataset.playing;
    }

    if (useSphere && diagramEl && sphereData) {
      if (!sphere) {
        sphere = createSphereRenderer(diagramEl, sphereData);
      }
    } else if (sphere) {
      sphere.setVisible(false);
      if (diagramEl) delete diagramEl.dataset.playing;
    }

    const activeIcarus = wantIcarus ? icarus : null;
    const activeSphere = useSphere ? sphere : null;

    if (deadline) delete document.documentElement.dataset.plateUntil;

    if (!activeIcarus && !activeSphere) return;

    // Render t = 0 before revealing so there is never a blank or unrendered frame.
    if (activeIcarus && plateEl) {
      activeIcarus.resize();
      activeIcarus.setOpacity(1);
      activeIcarus.setVisible(true);
      if (!activeIcarus.render(0)) {
        handleWebGLFailure();
      } else {
        plateEl.dataset.playing = "";
      }
    }
    if (activeSphere && diagramEl) {
      activeSphere.resize();
      activeSphere.setOpacity(1);
      activeSphere.setVisible(true);
      activeSphere.render(0);
      diagramEl.dataset.playing = "";
    }

    const liveIcarus = !webglFailed ? activeIcarus : null;
    if (!liveIcarus && !activeSphere) return;

    // Ensure globalTimeline isn't left paused by logo/brain.ts when tab is visible.
    if (!document.hidden && gsap.globalTimeline.paused()) {
      gsap.globalTimeline.resume();
    }

    const currentMode = mode;
    const dissolve = currentMode === "dissolve";
    const totalDuration = dissolve
      ? (liveIcarus ? ICARUS_DISSOLVE_START + ICARUS_DISSOLVE_DURATION : SPHERE_DURATION + 0.25)
      : (liveIcarus ? ICARUS_DURATION : SPHERE_DURATION);

    const clock = { t: 0 };
    lastT = 0;
    let sphereDone = !activeSphere;

    const tl = gsap.timeline({
      paused: document.hidden,
      onComplete() {
        if (myRun !== runId) return;
        timeline = null;
        settled = true;
        if (dissolve) {
          if (liveIcarus) {
            liveIcarus.setOpacity(0);
            liveIcarus.setVisible(false);
          }
          if (activeSphere) {
            activeSphere.setOpacity(0);
            activeSphere.setVisible(false);
          }
          clearPlayingAttrs();
        } else {
          if (activeSphere && !sphereDone) {
            activeSphere.render(SPHERE_DURATION);
            sphereDone = true;
          }
          if (liveIcarus && !webglFailed) {
            liveIcarus.render(ICARUS_DURATION);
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
          if (activeSphere && !sphereDone) {
            activeSphere.render(Math.min(clock.t, SPHERE_DURATION));
            if (clock.t >= SPHERE_DURATION) sphereDone = true;
          }
          if (liveIcarus && !webglFailed) {
            liveIcarus.render(clock.t);
          }
        },
      },
      0,
    );

    if (dissolve) {
      if (liveIcarus) {
        tl.to(
          liveIcarus.canvas,
          { opacity: 0, duration: ICARUS_DISSOLVE_DURATION, ease: "sine.inOut" },
          ICARUS_DISSOLVE_START,
        );
      }
      if (activeSphere) {
        tl.to(
          activeSphere.canvas,
          { opacity: 0, duration: 0.25, ease: "sine.inOut" },
          SPHERE_DURATION,
        );
      }
    }

    timeline = tl;
  }

  function preserveHoldCheck(initial: boolean, deadline: number): boolean {
    return initial && deadline > performance.now();
  }

  // Explicit visibility management so logo/brain.ts touching gsap.globalTimeline never desyncs us.
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      timeline?.pause();
    } else if (handlesPlayback()) {
      if (timeline) {
        if (gsap.globalTimeline.paused()) gsap.globalTimeline.resume();
        timeline.resume();
      } else if (settled && mode === "live") {
        // Re-present resting frame in case mobile Safari evicted the WebGL swapchain.
        if (icarus && !webglFailed) icarus.render(ICARUS_DURATION);
        if (sphere && wide.matches) sphere.render(SPHERE_DURATION);
      }
    }
  });

  window.addEventListener("resize", () => {
    if (!handlesPlayback()) return;
    if (resizeFrame) cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(() => {
      resizeFrame = 0;
      if (!handlesPlayback()) return;
      if (icarus && !webglFailed) {
        icarus.resize();
        if (timeline) icarus.render(lastT);
        else if (settled && mode === "live") icarus.render(ICARUS_DURATION);
      }
      if (sphere && wide.matches) {
        sphere.resize();
        if (timeline) sphere.render(Math.min(lastT, SPHERE_DURATION));
        else if (settled && mode === "live") sphere.render(SPHERE_DURATION);
      }
    });
  });

  wide.addEventListener("change", () => {
    if (!wide.matches && sphere) {
      sphere.destroy();
      sphere = null;
      if (diagramEl) delete diagramEl.dataset.playing;
    }
  });

  motion.addEventListener("change", () => {
    if (!motion.matches) stop();
  });

  window.addEventListener("pagehide", () => stop());

  // Build the small bottom-left journal-styled A/B switcher pill (visible only on Home in Stippling).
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
    updateUrlMode(next);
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

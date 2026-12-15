type VideoMap = Record<string, string>;

interface Slot {
  box: HTMLElement;
  kind: "plate" | "diagram";
  videos: VideoMap;
}

interface Target {
  slot: Slot;
  url: string;
  label: string;
}

function parseVideos(box: HTMLElement | null): VideoMap {
  if (!box?.dataset.videos) return {};
  try {
    const parsed = JSON.parse(box.dataset.videos);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function capitalize(name: string): string {
  return name ? name[0].toUpperCase() + name.slice(1) : "";
}

function diagramName(box: HTMLElement, art: string): string {
  const raw = art === "fineliner" ? (box.dataset.doodle || "") : (box.dataset.diagram || "");
  return raw === "saturn" ? "Saturn" : raw;
}

function formatLabel(targets: Target[]): string {
  if (targets.length === 2) return `Replay ${targets[0].label} and ${targets[1].label} animations`;
  if (targets.length === 1) return `Replay ${targets[0].label} animation`;
  return "";
}

const plateEl = document.querySelector<HTMLElement>(".margins .plate");
const diagramEl = document.querySelector<HTMLElement>(".margins .diagram");
const replay = document.querySelector<HTMLButtonElement>(".tools .replay");

const plateVideos = parseVideos(plateEl);
const diagramVideos = parseVideos(diagramEl);

const plateSlot: Slot | null = plateEl && Object.keys(plateVideos).length
  ? { box: plateEl, kind: "plate", videos: plateVideos }
  : null;
const diagramSlot: Slot | null = diagramEl && Object.keys(diagramVideos).length
  ? { box: diagramEl, kind: "diagram", videos: diagramVideos }
  : null;

if (replay && (plateSlot || diagramSlot)) {
  setup(plateSlot, diagramSlot, replay);
}

function setup(plate: Slot | null, diagram: Slot | null, button: HTMLButtonElement) {
  const motion = matchMedia("(prefers-reduced-motion: no-preference)");
  const wide = matchMedia("(width > 540px)");
  const active = new Map<HTMLElement, () => void>();

  function update(): Target[] {
    const art = document.documentElement.dataset.art || "";
    const targets: Target[] = [];
    if (motion.matches) {
      const plateUrl = plate?.videos[art];
      if (plate && plateUrl) {
        targets.push({ slot: plate, url: plateUrl, label: capitalize(plate.box.dataset.figure || "") });
      }
      const diagramUrl = art === "fineliner" ? diagram?.videos.fineliner : diagram?.videos.sky;
      if (diagram && wide.matches && diagramUrl) {
        targets.push({ slot: diagram, url: diagramUrl, label: diagramName(diagram.box, art) });
      }
    }
    const boxes = new Set(targets.map(t => t.slot.box));
    for (const [box, cancel] of active) {
      if (!boxes.has(box)) cancel();
    }
    button.hidden = !targets.length;
    const label = formatLabel(targets);
    if (label) {
      button.title = label;
      button.setAttribute("aria-label", label);
    }
    return targets;
  }

  function stop(preserveHold = false) {
    for (const cancel of active.values()) cancel();
    if (!preserveHold) delete document.documentElement.dataset.plateUntil;
  }

  async function play(initial = false) {
    const deadline = initial ? (Number(document.documentElement.dataset.plateUntil) || 0) : 0;
    stop(initial && deadline > performance.now());
    // Keep Replay available even if the initial hold expired before this module ran.
    const targets = update().filter(
      t => !initial || t.slot.kind !== "plate" || performance.now() < deadline
    );
    const starts = await Promise.all(targets.map(target =>
      prepare(target, targets.length > 1, initial && target.slot.kind === "plate" ? deadline : 0)
    ));
    // All surviving slots have a decoded frame. Reveal them in the same paint.
    for (const start of starts) start?.();
  }

  function prepare(target: Target, paired: boolean, deadline: number): Promise<(() => void) | undefined> {
    const { box } = target.slot;
    return new Promise(resolve => {
      const video = document.createElement("video");
      video.preload = "none";
      video.muted = true;
      video.defaultMuted = true;
      video.playsInline = true;
      video.disablePictureInPicture = true;
      let fade: Animation | undefined;
      let timeout = window.setTimeout(
        finish,
        deadline ? Math.max(0, deadline - performance.now()) : 8000
      );

      function finish() {
        if (active.get(box) !== finish) return;
        active.delete(box);
        if (deadline) delete document.documentElement.dataset.plateUntil;
        clearTimeout(timeout);
        window.removeEventListener("resize", finish);
        fade?.cancel();
        delete box.dataset.playing;
        video.remove();
        video.pause();
        video.removeAttribute("src");
        video.load();
        resolve(undefined); // A failed or cancelled slot must not block its partner.
      }

      function fadeOut() {
        if (active.get(box) !== finish) return;
        if (!motion.matches || !video.animate) return finish();
        clearTimeout(timeout);
        // Keep the last frame over the still until the video alone is transparent.
        fade = video.animate({ opacity: [1, 0] }, { duration: 120, easing: "ease-out", fill: "forwards" });
        window.addEventListener("resize", finish);
        void fade.finished.then(finish, finish);
      }

      function start() {
        if (active.get(box) !== finish) return;
        if (deadline) {
          if (!document.documentElement.dataset.plateUntil || performance.now() >= deadline) return finish();
          delete document.documentElement.dataset.plateUntil;
        }
        clearTimeout(timeout);
        timeout = window.setTimeout(finish, 8000);
        box.dataset.playing = "";
        if (paired) void video.play().catch(finish);
      }

      active.set(box, finish);
      video.addEventListener("ended", fadeOut, { once: true });
      video.addEventListener("error", finish);
      box.append(video);
      video.src = target.url;
      // Explicit play primes even preload=none on mobile. Hold the faster clip
      // at its first frame instead of letting it run during the other download.
      video.play().then(() => {
        if (active.get(box) !== finish) return;
        // The initial deadline includes time spent waiting for the partner.
        if (!deadline) clearTimeout(timeout);
        if (paired) video.pause();
        resolve(start);
      }).catch(finish);
    });
  }

  button.addEventListener("click", () => play());
  document.addEventListener("journal:edition", () => play());
  window.addEventListener("pagehide", () => stop());
  // A viewport or preference change can retire one slot without restarting the other.
  wide.addEventListener("change", update);
  motion.addEventListener("change", update);
  void play(true);
}

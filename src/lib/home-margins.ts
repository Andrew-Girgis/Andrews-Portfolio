// Live Stippling entry point for all four Stippling pages (Icarus, Odysseus, Prometheus, Sisyphus).
import { initMarginVideos } from "./diagram-video";
import { createStippleProto } from "./stipple-proto";

const plateEl = document.querySelector<HTMLElement>(".margins .plate");
const diagramEl = document.querySelector<HTMLElement>(".margins .diagram");

const proto = createStippleProto(plateEl, diagramEl);
initMarginVideos(proto);

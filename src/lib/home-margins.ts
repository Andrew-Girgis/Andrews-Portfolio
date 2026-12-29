// Home-only entry point: wires the live Stippling prototype with the margin video player.
import { initMarginVideos } from "./diagram-video";
import { createStippleProto } from "./stipple-proto";

const plateEl = document.querySelector<HTMLElement>(".margins .plate");
const diagramEl = document.querySelector<HTMLElement>(".margins .diagram");

const proto = createStippleProto(plateEl, diagramEl);
initMarginVideos(proto);

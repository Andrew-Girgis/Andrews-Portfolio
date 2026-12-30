import { odysseusBaseline, sisyphusBaseline } from "./baselines";
import { odysseusBowBreaker } from "./odysseus-bow-breaker";
import { odysseusStormSquall } from "./odysseus-storm-squall";
import { odysseusRisingSurf } from "./odysseus-rising-surf";
import { sisyphus3dRoll } from "./sisyphus-3d-roll";
import { sisyphusAvalanche } from "./sisyphus-avalanche";
import { sisyphusHumanPush } from "./sisyphus-human-push";
import type { PlaygroundFigure, StippleVariant } from "../types";

export const VARIANTS: Record<PlaygroundFigure, StippleVariant[]> = {
  odysseus: [
    odysseusBowBreaker,
    odysseusStormSquall,
    odysseusRisingSurf,
    odysseusBaseline,
  ],
  sisyphus: [
    sisyphus3dRoll,
    sisyphusAvalanche,
    sisyphusHumanPush,
    sisyphusBaseline,
  ],
};

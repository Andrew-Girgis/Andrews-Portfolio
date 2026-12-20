import type { Figure } from "./editions";

// The four-figure canon (#58). Each main tab has one figure, and each figure stands for one value.
// The card shows "<name> — <blurb>". The copy is a draft until Andrew confirms it. See /tmp/opus-questions.md.
export interface Myth {
  name: string;
  trait: string;
  wikipedia: string;
  blurb: string;
}

export const mythology: Partial<Record<Figure, Myth>> = {
  icarus: {
    name: "Icarus",
    trait: "Ambition",
    wikipedia: "https://en.wikipedia.org/wiki/Icarus",
    blurb: "In Greek myth, Icarus flew on wings of feathers and wax that his father Daedalus built, and climbed towards the sun. He stands for Andrew’s ambition: the will to reach higher than seems sensible, and to learn from the fall.",
  },
  sisyphus: {
    name: "Sisyphus",
    trait: "Persistence",
    wikipedia: "https://en.wikipedia.org/wiki/Sisyphus",
    blurb: "In Greek myth, Sisyphus was condemned to roll a boulder up a hill for eternity. Here he stands for hard work and persistence: staying with a job until it is done, and then going beyond it.",
  },
  odysseus: {
    name: "Odysseus",
    trait: "Curiosity",
    wikipedia: "https://en.wikipedia.org/wiki/Odysseus",
    blurb: "The hero of Homer’s Odyssey spent ten years finding his way home from Troy, and he could not pass a strange shore without exploring it. He stands for curiosity: the urge to see what lies past the next horizon, and to learn from every place along the way.",
  },
  prometheus: {
    name: "Prometheus",
    trait: "Ingenuity",
    wikipedia: "https://en.wikipedia.org/wiki/Prometheus",
    blurb: "The Titan Prometheus stole fire from the gods and gave it to humanity. He stands for ingenuity: building useful things from what is at hand, and sharing them so that others can build too.",
  },
};

export const mythFor = (figure: Figure): Myth | undefined => mythology[figure];

export type Figure = "icarus" | "odysseus" | "athena" | "prometheus" | "calliope" | "hermes" | "daedalus" | "sisyphus" | "ariadne";

export interface EditionTraits {
  edition: "ink" | "fineliner" | "fresco" | "tide" | "flight" | "press" | "line";
  art: "ink" | "fineliner" | "atlas" | "wash" | "contour";
  opening: "cap" | "asterisk" | "stars" | "plain" | "quote";
  exit: "ink-fade" | "flakes" | "smudge";
  loader: "quill" | "flight" | "constellation" | "ripple";
  summary: "ink" | "fineliner";
}

export const editions = [
  { edition: "ink", label: "Manuscript", art: "ink", opening: "cap", exit: "ink-fade", loader: "quill", summary: "ink" },
  { edition: "fineliner", label: "Fineliner", art: "fineliner", opening: "asterisk", exit: "flakes", loader: "flight", summary: "fineliner" },
  { edition: "fresco", label: "Fresco", art: "atlas", opening: "stars", exit: "flakes", loader: "constellation", summary: "fineliner" },
  { edition: "tide", label: "Tide Book", art: "wash", opening: "cap", exit: "smudge", loader: "ripple", summary: "fineliner" },
  { edition: "flight", label: "Flight Notes", art: "fineliner", opening: "cap", exit: "flakes", loader: "flight", summary: "fineliner" },
  { edition: "press", label: "Night Press", art: "ink", opening: "plain", exit: "smudge", loader: "quill", summary: "fineliner" },
  { edition: "line", label: "Single Line", art: "contour", opening: "quote", exit: "flakes", loader: "quill", summary: "fineliner" },
] as const satisfies readonly (EditionTraits & { label: string })[];

// Only ink and fineliner have drawings for every figure.
export function traitsForFigure(figure: Figure): EditionTraits[] {
  const fullRange = ["icarus", "odysseus", "athena", "prometheus", "sisyphus", "ariadne"].includes(figure);
  return editions.map(({ label, art, ...traits }) => ({
    ...traits,
    art: fullRange || art === "fineliner" ? art : "ink",
  }));
}

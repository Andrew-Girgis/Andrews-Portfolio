export type Figure = "icarus" | "odysseus" | "athena" | "prometheus" | "calliope" | "hermes" | "sisyphus" | "ariadne";

export interface EditionTraits {
  edition: "ink" | "fineliner" | "fresco" | "press";
  art: "ink" | "fineliner" | "atlas";
  opening: "cap" | "asterisk" | "stars" | "plain";
  exit: "ink-fade" | "flakes" | "smudge";
  loader: "quill" | "flight" | "constellation";
  summary: "ink" | "fineliner";
}

export const editions = [
  { edition: "ink", label: "Manuscript", art: "ink", opening: "cap", exit: "ink-fade", loader: "quill", summary: "ink" },
  { edition: "fineliner", label: "Fineliner", art: "fineliner", opening: "asterisk", exit: "flakes", loader: "flight", summary: "fineliner" },
  { edition: "fresco", label: "Fresco", art: "atlas", opening: "stars", exit: "flakes", loader: "constellation", summary: "fineliner" },
  { edition: "press", label: "Night Press", art: "ink", opening: "plain", exit: "smudge", loader: "quill", summary: "fineliner" },
] as const satisfies readonly (EditionTraits & { label: string })[];

// Only ink and fineliner have drawings for every figure.
export function traitsForFigure(figure: Figure): EditionTraits[] {
  const fullRange = ["icarus", "odysseus", "athena", "prometheus", "sisyphus", "ariadne"].includes(figure);
  return editions.map(({ label, art, ...traits }) => ({
    ...traits,
    art: fullRange || art === "fineliner" ? art : "ink",
  }));
}

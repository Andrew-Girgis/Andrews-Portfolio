export type Figure = "icarus" | "odysseus" | "athena" | "prometheus" | "calliope" | "hermes" | "sisyphus" | "ariadne";

export interface EditionTraits {
  edition: "ink" | "fineliner" | "fresco" | "stipple";
  art: "ink" | "fineliner" | "atlas" | "stipple";
  opening: "cap" | "asterisk" | "stars";
  exit: "ink-fade" | "flakes";
  loader: "quill" | "flight" | "constellation" | "stipple";
  summary: "ink" | "fineliner";
}

export const editions = [
  { edition: "ink", label: "Manuscript", art: "ink", opening: "cap", exit: "ink-fade", loader: "quill", summary: "ink" },
  { edition: "fineliner", label: "Fineliner", art: "fineliner", opening: "asterisk", exit: "flakes", loader: "flight", summary: "fineliner" },
  { edition: "fresco", label: "Fresco", art: "atlas", opening: "stars", exit: "flakes", loader: "constellation", summary: "fineliner" },
  { edition: "stipple", label: "Stippling", art: "stipple", opening: "cap", exit: "flakes", loader: "stipple", summary: "ink" },
] as const satisfies readonly (EditionTraits & { label: string })[];

// The figures each art set has drawings for. Ink covers every figure, so it fills the gaps.
const drawn: Record<EditionTraits["art"], readonly Figure[] | "all"> = {
  ink: "all",
  fineliner: "all",
  atlas: ["icarus", "odysseus", "athena", "prometheus", "sisyphus", "ariadne"],
  stipple: ["icarus", "odysseus", "prometheus", "sisyphus", "ariadne", "hermes"],
};

export function traitsForFigure(figure: Figure): EditionTraits[] {
  return editions.map(({ label, art, ...traits }) => ({
    ...traits,
    art: drawn[art] === "all" || drawn[art].includes(figure) ? art : "ink",
  }));
}

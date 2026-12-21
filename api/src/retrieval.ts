export const TOP_K = 5;
export const PROJECT_SOURCE = "portfolio-projects";
// Only the small, indexed portfolio source, never the research/coursework corpus.
export const PROJECT_LIMIT = 64;

type Chunk = { id: string; document_id: string; source: string; title: string | null; content: string };
type Match = { id: string; score: number };

const generic = new Set(`information about andrew girgis what which where when why who how does did was were
has have had ever his her him the and for with from that this can you tell show some any use uses used using
work works worked done built build made make projects project portfolio data experience`.split(/\s+/));

function words(text: string) {
  const tokens = text.toLowerCase().match(/[a-z0-9]{3,}|\b(?:ai|ml)\b/g) ?? [];
  return tokens.filter(word => !generic.has(word)).map(word => {
    if (word === "canadian" || word === "canadians") return "canada";
    if (word.length > 5 && word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
    if (word.length > 6 && word.endsWith("ly")) return word.slice(0, -2);
    return word;
  });
}

export function projectTerms(query: string) {
  return [...new Set(words(query))];
}

// Prefer direct evidence from at most two distinct projects. Leave the other slots
// in vector order. A non-vector match has no cosine score, not a similarity of zero.
export function rankChunks<T extends Chunk>(terms: string[], matches: Match[], rows: T[]) {
  const byId = new Map(rows.map(row => [row.id, row]));
  const scores = new Map(matches.map(match => [match.id, match.score]));
  const ranked: { chunk: T; score?: number }[] = [];
  const seen = new Set<string>();
  if (terms.length) {
    // A single incidental word (e.g. "study" in an education question) is not enough.
    const minimum = terms.length === 1 ? 1 : Math.max(2, Math.ceil(terms.length / 2));
    const candidates = [];
    for (const chunk of byId.values()) {
      if (chunk.source !== PROJECT_SOURCE) continue;
      const title = new Set(words(chunk.title ?? ""));
      const counts = new Map<string, number>();
      for (const word of words(chunk.content.replace(/^(Link|GitHub repository):.*$/gm, ""))) {
        counts.set(word, (counts.get(word) ?? 0) + 1);
      }
      const hits = terms.filter(term => counts.has(term));
      if (hits.length < minimum) continue;
      const strength = hits.reduce((sum, term) =>
        sum + Number(title.has(term)) + Number((counts.get(term) ?? 0) > 1), 0);
      candidates.push({ chunk, hits: hits.length, strength });
    }
    candidates.sort((a, b) => b.hits - a.hits || b.strength - a.strength ||
      (scores.get(b.chunk.id) ?? 0) - (scores.get(a.chunk.id) ?? 0) || a.chunk.id.localeCompare(b.chunk.id));
    for (const { chunk } of candidates) {
      if (seen.has(chunk.document_id)) continue;
      seen.add(chunk.document_id);
      ranked.push({ chunk, score: scores.get(chunk.id) });
      if (ranked.length === 2) break;
    }
  }
  for (const match of matches) {
    const chunk = byId.get(match.id);
    if (!chunk || ranked.some(item => item.chunk.id === chunk.id)) continue;
    ranked.push({ chunk, score: match.score });
    if (ranked.length === TOP_K) break;
  }
  return ranked;
}

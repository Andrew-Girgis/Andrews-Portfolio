import { describe, expect, it } from "vitest";
import { projectTerms, rankChunks, PROJECT_SOURCE, TOP_K } from "./retrieval";

function row(id: string, title: string, text: string, source = PROJECT_SOURCE) {
  return { id, document_id: id, source, title, content: `${title}\n${text}` };
}
const profile = row("bio", "About Andrew", "Andrew lives in Canada.", "curated-profile");
const census = row("census", "Canadian Census Data Explorer", "Uses Statistics Canada vectors.");
const driving = row("driving", "Driving Performance", "Canadian stocks and exports from Statistics Canada.");
const finance = row("bank", "Computare", "Imports Canadian bank statements.");
const coursework = Array.from({ length: TOP_K }, (_, i) => row(`course-${i}`, "Economics", "Canadian data", "curated-coursework"));
const neighbours = coursework.map(({ id }, i) => ({ id, score: 0.9 - i / 10 }));

describe("Cloudflare project retrieval", () => {
  it.each([
    "Has Andrew ever worked with Canadian data?",
    "What projects has Andrew built with Canadian data?",
    "Has Andrew used Statistics Canada data?",
  ])("recovers project evidence outside a coursework-only shortlist: %s", question => {
    const terms = projectTerms(`Information about Andrew Girgis: ${question}`);
    const results = rankChunks(terms, neighbours, [...coursework, finance, driving, census]);
    expect(results.map(result => result.chunk.id)).toEqual(["census", "driving", "course-0", "course-1", "course-2"]);
    expect(results[0].score).toBeUndefined();
    expect(results[2].score).toBe(neighbours[0].score);
  });

  it("does not count another piece of the same project as a second example", () => {
    const continuation = { ...census, id: "part-2" };
    const results = rankChunks(projectTerms("Canadian data"), [], [census, continuation, driving]);
    expect(results.map(({ chunk }) => chunk.document_id)).toEqual(["census", "driving"]);
  });

  it("keeps the true similarity, drops missing rows and removes duplicate chunks", () => {
    const results = rankChunks(projectTerms("census"), [
      { id: "absent", score: 0.99 }, { id: profile.id, score: 0.8 }, { id: census.id, score: 0.7 },
    ], [profile, census, census]);
    expect(results).toEqual([{ chunk: census, score: 0.7 }, { chunk: profile, score: 0.8 }]);
  });

  it("ignores generic first-turn words, links and incidental topic overlap", () => {
    expect(projectTerms("Information about Andrew Girgis: What projects has he built?")).toEqual([]);
    const study = row("paper", "A study of stocks", "Link: https://example.org/university");
    const matches = [{ id: profile.id, score: 0.5 }];
    for (const question of ["What did Andrew study at university?", "Where did Andrew go to university?", "What is his role at Quartermaster?"]) {
      expect(rankChunks(projectTerms(question), matches, [study, profile, driving])).toEqual([{ chunk: profile, score: 0.5 }]);
    }
  });
});

import assert from "node:assert/strict";
import test from "node:test";
import { buildCorpus } from "./reindex-knowledge.mjs";

const { chunks, documents } = buildCorpus();
const portfolio = chunks.filter(chunk => chunk.metadata.source === "portfolio-projects");

test("each portfolio chunk carries its project identity, subject and tools before the body", () => {
  const projects = documents.filter(doc => doc.source === "portfolio-projects");
  assert.ok(projects.length > 0);
  for (const doc of projects) {
    const pieces = portfolio.filter(chunk => chunk.documentId === doc.id);
    assert.ok(pieces.length, doc.id);
    for (const chunk of pieces) {
      assert.ok(chunk.content.startsWith(`Andrew Girgis portfolio project: ${doc.title}\n`));
      assert.ok(chunk.content.includes(`technology: ${doc.metadata.tags.technology.join(", ")}`));
      assert.ok(chunk.content.includes("domain: "));
    }
  }
});

test("the Canadian projects include evidence with and without a subtitle", () => {
  const census = portfolio.find(chunk => chunk.documentId === "project:census-data-explorer");
  const driving = portfolio.find(chunk => chunk.documentId === "project:automotive-dashboard");
  assert.match(census.content, /public policy[\s\S]+Statistics Canada vectors/);
  assert.match(driving.content, /Analyzing Canada's Automotive Stocks[\s\S]+Statistics Canada data/);
  assert.doesNotMatch(census.content, /undefined|null/);
});

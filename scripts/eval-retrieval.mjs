// No chat calls or storage writes. --live requires an index built from this checkout.
import { buildCorpus } from "./reindex-knowledge.mjs";
import { projectTerms, rankChunks, PROJECT_SOURCE, PROJECT_LIMIT, TOP_K } from "../api/src/retrieval.ts";
import manifest from "../api/knowledge/manifest.json" with { type: "json" };

// Identify evidence by document + zero-based chunk, not a hash that changes on edits.
const projects = (...ids) => ids.map(id => `project:${id}#0`);
const canadian = projects("census-data-explorer", "automotive-dashboard", "municipalities-budget-scraper", "computare", "public-jobs-scraper");
const cases = [
  ["Has Andrew ever worked with Canadian data?", canadian, 2],
  ["What projects has Andrew built with Canadian data?", canadian, 2],
  ["Has Andrew used Statistics Canada data?", projects("census-data-explorer", "automotive-dashboard"), 2],
  ["What census work has Andrew done?", projects("census-data-explorer")],
  ["Has Andrew worked with geospatial data?", projects("argus", "property-geocode-checker")],
  ["Which app extracts Canadian bank statements?", projects("computare")],
  ["How did Andrew find audited municipal financial reports?", projects("municipalities-budget-scraper")],
  ["Did he collect government job postings across countries?", projects("public-jobs-scraper")],
  ["What ETL pipeline processes waste collection schedules?", projects("municipal-waste-schedule-etl")],
  ["Which dashboard compares automotive returns to the TSX?", projects("automotive-dashboard")],
  ["Has Andrew visualized Toronto fire incidents?", projects("toronto-fire-incidents-plotly")],
  ["What has he built with voice AI to help repair appliances?", projects("adio")],
  ["Which developer tool sets up Kaggle competitions in the terminal?", projects("kag")],
  ["What productivity tool connects to Outlook via Microsoft Graph?", projects("microsoft-workspace-skill")],
  ["What software transcribes interviews locally?", projects("hushscript")],
  ["Has he trained a CNN on CIFAR-10?", projects("deep-learning-cnn-cifar10")],
  ["Which model predicts house prices?", projects("ml-house-price-prediction")],
  ["What computer vision project uses CCTV footage?", projects("accidents-cvpr")],
  ["What did Andrew study at university?", ["curated-profile:about-andrew.md#3", "curated-profile:andrew-s-resume.md#0", "curated-profile:andrew-general-information.md#0", "curated-profile:andrew-girgis-profile.md#6"]],
  ["What does Andrew do at Quartermaster?", ["curated-profile:about-andrew.md#6", "curated-profile:andrew-girgis-profile.md#2", "curated-profile:andrew-s-resume.md#0"]],
  ["What are Andrew's hobbies outside work?", ["curated-profile:about-andrew.md#17", "curated-profile:andrew-general-information.md#1"]],
  ["Why is the assistant named Sierra?", ["curated-sierra:sierra-origin.md#0"]],
  ["What was the topic of the Rotman Datathon 2025 report?", ["curated-project-docs:datathon-2025-girgis-gong-report.md#0"]],
  ["Did his ECON 673 paper study oil prices and EV subsidies?", [0, 1, 2, 3].map(i => `curated-research:econ-673-final-paper.md#${i}`)],
  ["Which STAT 847 coursework looked at horse odds?", [1, 3].map(i => `curated-coursework:stat847-analysis1.md#${i}`)],
];

const { chunks } = buildCorpus();
const key = chunk => `${chunk.documentId}#${chunk.chunkIndex}`;
const keys = new Set(chunks.map(key));
for (const [, expected] of cases) {
  for (const id of expected) if (!keys.has(id)) throw new Error(`Missing expected chunk: ${id}`);
}
const queries = cases.map(([question]) => `Information about Andrew Girgis: ${question}`);

// Deterministic TF-IDF cosine proxy for offline regression checks, NOT Cohere scores.
function offlineSearch() {
  const words = text => text.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  const frequency = new Map();
  for (const { content } of chunks) {
    for (const word of new Set(words(content))) frequency.set(word, (frequency.get(word) ?? 0) + 1);
  }
  function vector(text) {
    const weights = new Map();
    for (const word of words(text)) {
      const idf = Math.log((chunks.length + 1) / (1 + (frequency.get(word) ?? 0)));
      weights.set(word, (weights.get(word) ?? 0) + idf);
    }
    const norm = Math.hypot(...weights.values()) || 1;
    for (const [word, weight] of weights) weights.set(word, weight / norm);
    return weights;
  }
  const docs = chunks.map(chunk => vector(chunk.content));
  return query => {
    const terms = [...vector(query)];
    return docs.map((doc, i) => ({
      id: chunks[i].id,
      score: terms.reduce((sum, [word, weight]) => sum + weight * (doc.get(word) ?? 0), 0),
    })).sort((a, b) => b.score - a.score).slice(0, TOP_K);
  };
}

async function liveSearch() {
  const { COHERE_API_KEY, CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID } = process.env;
  if (!COHERE_API_KEY || !CLOUDFLARE_API_TOKEN || !CLOUDFLARE_ACCOUNT_ID) throw new Error("Missing Cohere or Cloudflare credentials");
  async function request(url, token, body) {
    const response = await fetch(url, {
      method: body ? "POST" : "GET",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(body), signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) throw new Error(`${new URL(url).hostname}: HTTP ${response.status}`);
    return response.json();
  }
  const index = `https://api.cloudflare.com/client/v4/accounts/${CLOUDFLARE_ACCOUNT_ID}/vectorize/v2/indexes/${manifest.vectorize.indexName}`;
  const ids = new Set();
  let cursor = "";
  do {
    const { result } = await request(`${index}/list?count=1000${cursor}`, CLOUDFLARE_API_TOKEN);
    for (const row of result.vectors) ids.add(row.id);
    cursor = result.isTruncated ? `&cursor=${encodeURIComponent(result.nextCursor)}` : "";
  } while (cursor);
  const missing = chunks.filter(chunk => !ids.has(chunk.id));
  if (missing.length || ids.size !== chunks.length) {
    throw new Error(`Index differs from checkout: ${missing.length} missing, ${ids.size - chunks.length + missing.length} extra. No embeddings requested.`);
  }
  const config = manifest.embedding;
  const { embeddings } = await request("https://api.cohere.com/v2/embed", COHERE_API_KEY, {
    texts: queries, model: config.model, input_type: config.queryInputType,
    output_dimension: config.outputDimension, embedding_types: [config.embeddingType],
  });
  return async (_, i) => {
    const { result } = await request(`${index}/query`, CLOUDFLARE_API_TOKEN, {
      vector: embeddings.float[i], topK: TOP_K, returnMetadata: "none",
    });
    return result.matches;
  };
}

const live = process.argv.includes("--live");
console.log(live ? "Live Cohere + Vectorize; local chunk hydration" : "Offline TF-IDF proxy (not live retrieval)");
const search = live ? await liveSearch() : offlineSearch();
const rows = chunks.map(chunk => ({ ...chunk, document_id: chunk.documentId, source: chunk.metadata.source }));
const byId = new Map(rows.map(row => [row.id, row]));
const portfolio = rows.filter(row => row.source === PROJECT_SOURCE);
if (portfolio.length > PROJECT_LIMIT) throw new Error("Portfolio exceeds the Worker's project lookup limit");
let baseline = 0;
let hybrid = 0;
for (const [i, [question, expected, minimum = 1]] of cases.entries()) {
  const matches = await search(queries[i], i);
  const neighbours = matches.map(match => byId.get(match.id));
  const ranked = rankChunks(projectTerms(queries[i]), matches, [...neighbours, ...portfolio]);
  const before = neighbours.map(key);
  const after = ranked.map(({ chunk }) => key(chunk));
  const hits = found => expected.filter(id => found.includes(id)).length;
  if (hits(before) >= minimum) baseline++;
  if (hits(after) >= minimum) hybrid++;
  console.log(`${hits(after) >= minimum ? "PASS" : "MISS"} ${hits(before)} → ${hits(after)} (need ${minimum}) ${question}`);
  if (i < 2 || hits(after) < minimum) console.log("  ", before.join(", "), "\n  →", after.join(", "));
}
console.log(`Pass@${TOP_K} on same corpus: neighbours ${baseline}/${cases.length}, hybrid ${hybrid}/${cases.length}`);

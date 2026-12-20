// Sample prompts that cycle in an empty, focused chat input (issue #59).
// - Only "live" prompts are shown. "eval" prompts wait until Sierra answers them well
//   or until their source document exists. Keep them here for the answer checks.
// - An id is stable: give a reworded prompt a new id so analytics can compare them.
// - `rare` is the chance that a prompt is in the pool for one page load.
// - Article prompts are templates: "{title}" becomes the article's title.

export interface SamplePrompt {
  id: string;
  text: string;
  status: "live" | "eval";
  rare?: number;
}

type Pool = "home" | "services" | "writing" | "projects" | "article";

const pools: Record<Pool, SamplePrompt[]> = {
  home: [
    { id: "home-projects", text: "Tell me about Andrew’s projects.", status: "live" },
    { id: "home-canadian-data", text: "What projects has Andrew done with Canadian data?", status: "live" },
    { id: "home-ai-tools", text: "What AI tools has Andrew built?", status: "live" },
    { id: "home-research", text: "What research has Andrew published?", status: "live" },
    { id: "home-book", text: "How do I book a call with Andrew?", status: "live" },
    { id: "home-education", text: "Where did Andrew study?", status: "live" },
    { id: "home-experience", text: "What’s Andrew’s work experience?", status: "live" },
    { id: "home-outside-work", text: "What does Andrew do outside of work?", status: "live" },
    { id: "home-competitions", text: "What competitions has Andrew entered?", status: "live" },
    { id: "home-resume", text: "Summarize Andrew’s resume.", status: "live" },
    { id: "home-movies", text: "What are Andrew’s top three movies?", status: "live" },
    { id: "home-sierra", text: "Why is this AI called Sierra?", status: "live", rare: 0.2 },
    // Waits for a setup document in api/knowledge/sources/profile/.
    { id: "home-tech-stack", text: "What’s Andrew’s usual tech stack?", status: "eval" },
    { id: "home-hardware", text: "What’s Andrew’s hardware setup?", status: "eval" },
    // Kept for Sierra evals: the answers are not reliable yet.
    { id: "home-econ-to-data", text: "How did Andrew go from economics to data science?", status: "eval" },
    { id: "home-proudest", text: "Which project is Andrew proudest of?", status: "eval" },
    { id: "home-tech-econ", text: "Where do technology and economics meet in Andrew’s work?", status: "eval" },
  ],
  services: [
    { id: "services-aeo", text: "What is AEO, and why does it matter?", status: "live" },
    { id: "services-website-process", text: "How does a website project with Andrew work?", status: "live" },
    { id: "services-website-business", text: "Can Andrew build a website for my business?", status: "live" },
    { id: "services-maintenance", text: "What happens after my website launches?", status: "live" },
    { id: "services-drone", text: "Does Andrew do drone photography?", status: "live" },
    { id: "services-listing", text: "Can Andrew shoot aerial photos of a listing?", status: "live" },
    { id: "services-golf", text: "What does a golf course flyover include?", status: "live" },
    { id: "services-book-shoot", text: "How do I book a drone shoot?", status: "live" },
  ],
  writing: [
    { id: "writing-start", text: "Which article should I read first?", status: "live" },
    { id: "writing-ev-canada", text: "What did Andrew find about EV sales in Canada?", status: "live" },
    { id: "writing-congestion", text: "What can Toronto learn about congestion pricing?", status: "live" },
    { id: "writing-methods", text: "What methods show up across Andrew’s research?", status: "live" },
    { id: "writing-themes", text: "Summarize Andrew’s writing in three themes.", status: "live" },
    { id: "writing-newest", text: "What’s the newest piece about?", status: "live" },
  ],
  projects: [
    { id: "projects-best", text: "Which project best shows Andrew’s skills?", status: "live" },
    { id: "projects-adio", text: "How does Adio work?", status: "live" },
    { id: "projects-computare", text: "What is Computare?", status: "live" },
    { id: "projects-scrapers", text: "Why did Andrew build so many scrapers?", status: "live" },
    { id: "projects-ml", text: "What machine learning projects has Andrew done?", status: "live" },
    { id: "projects-open-source", text: "Which projects are open source?", status: "live" },
  ],
  article: [
    { id: "article-summarize", text: "Summarize “{title}”", status: "live" },
    { id: "article-data", text: "What data is behind “{title}”?", status: "live" },
    { id: "article-finding", text: "What’s the key finding in “{title}”?", status: "live" },
    { id: "article-explain", text: "Explain “{title}” simply.", status: "live" },
    { id: "article-projects", text: "Which projects relate to “{title}”?", status: "live" },
  ],
};

export function poolForPath(path: string): Pool | undefined {
  const page = path.replace(/\/?$/, "/");
  if (page === "/") return "home";
  if (page === "/services/") return "services";
  if (page === "/writing/") return "writing";
  if (page.startsWith("/writing/")) return "article";
  if (page === "/projects/") return "projects";
  return undefined;
}

// The live prompts for a page, with an article title filled in. Evals are left out.
export function samplePromptsFor(path: string, title?: string): SamplePrompt[] {
  const pool = poolForPath(path);
  if (!pool || (pool === "article" && !title)) return [];
  return pools[pool]
    .filter(prompt => prompt.status === "live")
    .map(prompt => ({ ...prompt, text: fillTitle(prompt.text, title) }));
}

// A title that ends a sentence keeps its own mark: “…skills?” rather than “…skills?”?
function fillTitle(text: string, title = ""): string {
  return text.replace("{title}", title).replace(/([?.!])”[?.!]$/, "$1”");
}

// Every prompt, for answer checks and evals.
export const allSamplePrompts = pools;

import type { Project } from "./types";

export const categories = [
  "ai",
  "data-science",
  "data-engineering",
  "data-visualization",
  "developer-tools",
  "finance",
  "civic-tech",
  "productivity",
  "consumer-tech",
];

const categoryAliases: Record<string, string[]> = {
  ai: ["ai", "ai-agents", "voice-ai", "computer-vision", "deep-learning", "openai", "gemini", "pgvector"],
  "data-science": [
    "data-science",
    "computer-vision",
    "deep-learning",
    "predictive-model",
    "research",
    "text-analysis",
    "natural-language-processing",
    "sentiment-analysis",
    "scikit-learn",
    "tensorflow",
    "keras",
    "nltk",
    "garch",
    "var",
  ],
  "data-engineering": ["data-engineering", "etl-pipeline", "scraper", "data-pipeline", "web-scraping"],
  "data-visualization": ["data-visualization", "dashboard", "network-visualization", "shiny", "gephi"],
  "developer-tools": ["developer-tools", "agent-tooling", "cli", "tui", "project-scaffolding"],
  finance: ["finance", "fintech", "personal-finance", "real-estate"],
  "civic-tech": ["civic-tech", "public-policy", "government", "demographics"],
  productivity: ["productivity"],
  "consumer-tech": ["consumer-tech"],
};

export const projectMatchesCategory = (project: Project, category: string) => {
  const aliases = categoryAliases[category] ?? [category];
  const projectTags = [
    ...project.tags.technology,
    ...project.tags.domain,
    ...project.tags.type,
    ...project.tags.method,
  ];

  return aliases.some((alias) => projectTags.includes(alias));
};

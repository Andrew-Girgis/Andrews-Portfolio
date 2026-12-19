export interface ProjectTag {
  technology: string[];
  domain: string[];
  type: string[];
  method: string[];
}

export interface Project {
  id: string;
  title: string;
  subtitle?: string;
  description: string;
  image?: string;
  imageAlt?: string;
  imagePosition?: string;
  status: "available" | "coming-soon";
  link: string;
  githubRepo?: string;
  lastCommitDate?: string;
  tags: ProjectTag;
  featured?: boolean;
}

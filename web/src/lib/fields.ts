/**
 * Job fields a user can pick in Pengaturan. Each field contributes title keywords (used by
 * scoring) and suggested skills. profile.keywords = union(selected fields) + custom keywords.
 */
export type Field = { id: string; label: string; keywords: string[]; skills: string[] };

export const FIELDS: Field[] = [
  {
    id: "data",
    label: "Data & Analitik",
    keywords: [
      "data",
      "data analyst",
      "analyst",
      "analytics",
      "data engineer",
      "business intelligence",
      "bi",
      "etl",
    ],
    skills: ["SQL", "Python", "Excel", "Tableau", "Power BI"],
  },
  {
    id: "ai",
    label: "AI & Machine Learning",
    keywords: [
      "ai",
      "machine learning",
      "ml",
      "llm",
      "data scientist",
      "deep learning",
      "nlp",
      "computer vision",
    ],
    skills: ["Python", "Machine Learning", "PyTorch", "TensorFlow", "LLM"],
  },
  {
    id: "software",
    label: "Software Engineering",
    keywords: [
      "software engineer",
      "software",
      "backend",
      "frontend",
      "full stack",
      "fullstack",
      "developer",
      "programmer",
      "web",
      "mobile",
      "android",
      "ios",
    ],
    skills: ["JavaScript", "TypeScript", "React", "Node.js", "Java", "Go"],
  },
  {
    id: "automation",
    label: "Automation, Cloud & DevOps",
    keywords: [
      "automation",
      "devops",
      "cloud",
      "infrastructure",
      "sre",
      "rpa",
      "qa",
      "it support",
      "network",
    ],
    skills: ["Docker", "Kubernetes", "CI/CD", "Linux", "AWS"],
  },
  {
    id: "design",
    label: "Desain UI/UX & Grafis",
    keywords: [
      "ui",
      "ux",
      "ui/ux",
      "designer",
      "product design",
      "graphic design",
      "visual",
      "illustrator",
    ],
    skills: ["Figma", "Adobe Illustrator", "Adobe Photoshop", "Prototyping"],
  },
  {
    id: "product",
    label: "Produk & Proyek",
    keywords: [
      "product",
      "product manager",
      "product management",
      "project",
      "project manager",
      "scrum",
      "business analyst",
    ],
    skills: ["Jira", "Excel", "SQL", "Figma"],
  },
  {
    id: "marketing",
    label: "Marketing & Konten",
    keywords: [
      "marketing",
      "digital marketing",
      "social media",
      "content",
      "content creator",
      "seo",
      "copywriter",
      "brand",
      "creative",
    ],
    skills: ["SEO", "Google Analytics", "Meta Ads", "Canva", "Copywriting"],
  },
  {
    id: "business",
    label: "Bisnis, Keuangan & HR",
    keywords: [
      "business development",
      "sales",
      "finance",
      "accounting",
      "operations",
      "hr",
      "human resources",
      "admin",
      "procurement",
    ],
    skills: ["Excel", "Accounting", "Google Sheets"],
  },
];

const BY_ID = new Map(FIELDS.map((f) => [f.id, f]));

export function fieldKeywords(ids: string[]): string[] {
  return [...new Set(ids.flatMap((id) => BY_ID.get(id)?.keywords ?? []))];
}

export function fieldSkills(ids: string[]): string[] {
  return [...new Set(ids.flatMap((id) => BY_ID.get(id)?.skills ?? []))];
}

/** Keywords the user typed themselves (not provided by a selected field). */
export function customKeywords(keywords: string[], ids: string[]): string[] {
  const fromFields = new Set(fieldKeywords(ids));
  return keywords.filter((k) => !fromFields.has(k));
}

export function isFieldId(id: string): boolean {
  return BY_ID.has(id);
}

export const TEMPLATE_IDS = ["classic", "bold", "kennel", "poster"] as const;
export type TemplateId = (typeof TEMPLATE_IDS)[number];

export interface TemplateInfo {
  id: TemplateId;
  name: string;
  detail: string;
  premium: boolean;
  width: number;
  height: number;
}

export const TEMPLATES: TemplateInfo[] = [
  {
    id: "classic",
    name: "Classic card",
    detail: "A paper card with the photo, the name, and the ask. Free.",
    premium: false,
    width: 1080,
    height: 1350,
  },
  {
    id: "bold",
    name: "Full bleed",
    detail: "The photo fills the card. Type sits on a dark scrim.",
    premium: true,
    width: 1080,
    height: 1350,
  },
  {
    id: "kennel",
    name: "Kennel card",
    detail: "A shelter-style card with a short story and a contact band.",
    premium: true,
    width: 1080,
    height: 1350,
  },
  {
    id: "poster",
    name: "Poster",
    detail: "A taller sheet with more of the story and the money line.",
    premium: true,
    width: 1080,
    height: 1620,
  },
];

export function templateInfo(id: TemplateId): TemplateInfo {
  return TEMPLATES.find((item) => item.id === id) ?? TEMPLATES[0];
}

export interface Fixes {
  crop: boolean;
  exposure: boolean;
  contrast: boolean;
  sharpen: boolean;
  color: boolean;
}

export function emptyFixes(): Fixes {
  return { crop: false, exposure: false, contrast: false, sharpen: false, color: false };
}

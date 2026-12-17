export const FEATURE_KEYS = [
  "sharpness",
  "exposure",
  "contrast",
  "color",
  "size",
  "centering",
  "eyes",
  "background",
] as const;

export type FeatureKey = (typeof FEATURE_KEYS)[number];

export type Confidence = "high" | "medium" | "low";

export interface CropRect {
  x: number;
  y: number;
  w: number;
  h: number;
  useful: boolean;
}

export interface SubjectGeom {
  found: boolean;
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
}

export type EyeMode = "pair" | "single" | "none" | "too-small";

export interface RawMeasures {
  laplacianVar: number;
  meanLuma: number;
  clipFraction: number;
  lumaStd: number;
  colorfulness: number;
  subjectArea: number;
  centerDist: number;
  edgeRatio: number | null;
  eyeMode: EyeMode;
  eyeQuality: number;
  workWidth: number;
  workHeight: number;
}

export interface Extraction {
  values: number[];
  mask: number[];
  confidence: Confidence[];
  raw: RawMeasures;
  subject: SubjectGeom;
  crop: CropRect;
}

export interface Suggestion {
  id: string;
  title: string;
  detail: string;
  fix: "crop" | "exposure" | "contrast" | "sharpen" | "color" | null;
  impact: number;
}

export type ScoreSource = "onnx" | "formula";

export interface Analysis {
  score: number;
  scoreSource: ScoreSource;
  modelId: string;
  extraction: Extraction;
  suggestions: Suggestion[];
  /** Tips from the appeal model's 12 flag outputs. Empty when that model did not run. */
  flagTips: string[];
  narrative: string;
  band: ScoreBand;
}

export interface ScoreBand {
  id: "ready" | "workable" | "fix" | "weak";
  label: string;
}

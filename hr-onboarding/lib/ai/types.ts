// Shared shapes for the AI layer. Every AI feature has two
// implementations with the same output shape: an LLM version (used when a
// key is configured) and a built-in heuristic version (used otherwise),
// so the product works — and stays auditable — without any API key.

export type SentimentLabel = "positive" | "neutral" | "warning" | "negative";

export type ThemeTag =
  | "manager"
  | "teammates"
  | "environment"
  | "workload"
  | "clarity"
  | "growth"
  | "other";

export type CommentAnalysis = {
  sentiment: number; // -1 .. 1
  label: SentimentLabel;
  themes: ThemeTag[];
  contradictory: boolean; // words are worse than the numeric scores
  note: string; // one-line human explanation
  source: "heuristic" | "llm";
};

export type RecommendedAction = {
  title: string;
  detail: string;
  owner: string; // "HR", "Manager", or a name
  dueInDays: number;
};

export type RiskLevel = "low" | "medium" | "high";

export type HireBriefingData = {
  flightRisk: number; // 0-100, internal — the UI only shows the level
  band: RiskLevel;
  summary: string;
  concerns: string[];
  positives: string[];
  recommendedActions: RecommendedAction[];
  source: string;
};

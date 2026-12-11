// Built-in comment analysis (no API key needed). A small, transparent
// NLP-lite model: weighted sentiment lexicon with negation handling plus
// theme keyword detection. It is intentionally readable so HR can audit
// *why* a comment was flagged.

import type { CommentAnalysis, SentimentLabel, ThemeTag } from "./types";

// Weighted sentiment lexicon: 0..1 = how strongly the word leans.
const NEGATIVE_WORDS: Record<string, number> = {
  bad: 0.5, awful: 0.7, terrible: 0.8, horrible: 0.8, worst: 0.7,
  hate: 0.8, hated: 0.8, frustrating: 0.6,
  frustrated: 0.6, frustration: 0.5, overwhelmed: 0.6, overwhelming: 0.6,
  stressful: 0.6, stressed: 0.5, chaotic: 0.6, confusing: 0.5, confused: 0.4,
  unclear: 0.4, lost: 0.4, ignored: 0.6, isolating: 0.6, isolated: 0.6,
  alone: 0.5, excluded: 0.6, unwelcoming: 0.7, unhelpful: 0.4,
  unsupported: 0.7, micromanaged: 0.6, dismissed: 0.5, unhappy: 0.6,
  disappointed: 0.4, worried: 0.4, anxious: 0.5, nervous: 0.3,
  struggling: 0.5, difficult: 0.4, slow: 0.2, boring: 0.4,
  menial: 0.4, useless: 0.6, pointless: 0.5, unfair: 0.5, rude: 0.6,
  cold: 0.3, distant: 0.4, tense: 0.4, toxic: 0.8, drained: 0.6,
  exhausted: 0.6, "hard to reach": 0.5, unreachable: 0.5, mess: 0.4,
  messy: 0.4, complain: 0.3, complaint: 0.3, concern: 0.3, concerns: 0.3,
  problem: 0.3, problems: 0.3, issue: 0.2, issues: 0.2, wrong: 0.3,
  mistake: 0.3, mistakes: 0.3, quitting: 0.9, quit: 0.9, regret: 0.7,
  leaving: 0.5, miserable: 0.8, stuck: 0.4, behind: 0.2, blocked: 0.3,
  blocker: 0.3, blockers: 0.3, unorganized: 0.4, disorganized: 0.4,
  hectic: 0.4, overload: 0.6,
};

const POSITIVE_WORDS: Record<string, number> = {
  good: 0.4, great: 0.6, awesome: 0.7, amazing: 0.7, fantastic: 0.7,
  wonderful: 0.6, excellent: 0.7, love: 0.7, loved: 0.7, loving: 0.6,
  like: 0.2, liked: 0.3, enjoy: 0.5, enjoying: 0.6, enjoyed: 0.5,
  happy: 0.6, excited: 0.6, grateful: 0.5, thankful: 0.5,
  supportive: 0.6, helpful: 0.4, friendly: 0.5, welcoming: 0.6,
  inclusive: 0.5, included: 0.5, appreciated: 0.5, valued: 0.5,
  comfortable: 0.4, confident: 0.4, clear: 0.3, clarity: 0.3,
  learning: 0.3, growing: 0.4, improving: 0.4, improved: 0.4,
  smooth: 0.3, easy: 0.2, fast: 0.15, quick: 0.15, motivated: 0.5,
  energized: 0.5, proud: 0.4, nice: 0.3, kind: 0.3, warm: 0.3,
  organized: 0.3, structured: 0.3, mentor: 0.2, mentoring: 0.3,
  momentum: 0.3, progress: 0.3, settled: 0.3, productive: 0.4,
};

// Negations flip the sign of the word that follows (within 3 tokens).
const NEGATIONS = new Set([
  "not", "no", "never", "isn't", "wasn't", "aren't", "weren't", "don't",
  "didn't", "doesn't", "hasn't", "haven't", "can't", "cannot", "couldn't",
  "won't", "wouldn't", "hardly", "barely", "rarely", "lack", "lacking",
  "without",
]);

// Phrases that signal trouble even without lexicon words.
const NEGATIVE_PHRASES: Record<string, number> = {
  "doesn't know": 0.4, "don't know": 0.4, "hasn't had": 0.4,
  "haven't had": 0.4, "never had": 0.5, "no idea": 0.5, "not sure": 0.25,
  "nothing yet": 0.3, "left out": 0.5, "on my own": 0.4, "figuring out alone": 0.4,
  "no one": 0.4, "nobody": 0.4, "still waiting": 0.4, "i guess": 0.25,
  "was told": 0.2, "supposed to": 0.25,
};

const NEGATIVE_SINGLE_WORDS: Record<string, number> = {
  whatever: 0.35, meh: 0.4, eh: 0.3, allegedly: 0.2, supposedly: 0.2,
};

const ALL_NEGATIVE: Record<string, number> = {
  ...NEGATIVE_WORDS,
  ...NEGATIVE_PHRASES,
  ...NEGATIVE_SINGLE_WORDS,
};

const THEME_KEYWORDS: Record<Exclude<ThemeTag, "other">, string[]> = {
  manager: [
    "manager", "boss", "supervisor", "1:1", "one-on-one", "one on one",
    "guidance", "direction", "feedback", "micromanag", "unreachable",
    "hard to reach", "unresponsive", "leadership", "check-in",
    "checkin", "review", "expectations set", "supportive", "support",
  ],
  teammates: [
    "team", "teammate", "teammates", "colleague", "colleagues", "coworker",
    "coworkers", "buddy", "friend", "friendly", "welcoming", "included",
    "isolate", "isolated", "alone", "ignored", "clique", "excluded",
    "introductions", "intro", "peer", "peers", "lunch",
  ],
  environment: [
    "environment", "office", "desk", "noise", "noisy", "chaotic", "culture",
    "morale", "remote", "wfh", "open plan", "building", "commute",
    "workspace", "atmosphere", "vibes",
  ],
  workload: [
    "workload", "overwhelm", "overworked", "too much", "swamped", "busy",
    "stress", "pressure", "deadline", "burnout", "backlog", "overtime",
    "pace", "understaffed",
  ],
  clarity: [
    "unclear", "uncertainty", "expectations", "confus", "no idea",
    "directionless", "priorit", "ambiguous", "vague", "onboarding plan",
    "what to do", "lost", "guessing", "assum", "wandering",
  ],
  growth: [
    "learn", "learning", "growth", "career", "develop", "challenging",
    "challenge", "mentoring", "training", "boring", "menial", "skill",
    "skills", "opportunit", "stretch",
  ],
};

function countOccurrences(lower: string, phrase: string): number {
  let count = 0;
  let idx = lower.indexOf(phrase);
  while (idx !== -1) {
    count++;
    idx = lower.indexOf(phrase, idx + phrase.length);
  }
  return count;
}

function matchWords(
  lower: string,
  lexicon: Record<string, number>
): { net: number; hits: number } {
  let net = 0;
  let hits = 0;
  // Multi-word phrases first (exact substring), then single words with
  // negation lookahead.
  for (const [phrase, weight] of Object.entries(lexicon)) {
    if (!phrase.includes(" ")) continue;
    const n = countOccurrences(lower, phrase);
    if (n > 0) {
      net += weight * n;
      hits += n;
    }
  }

  const tokens = lower.split(/[^a-z']+/).filter(Boolean);
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    const weight = lexicon[token];
    if (!weight || token.includes(" ")) continue;
    let signed = weight;
    for (let j = Math.max(0, i - 3); j < i; j++) {
      if (NEGATIONS.has(tokens[j])) {
        signed = -weight;
        break;
      }
    }
    net += signed;
    hits++;
  }
  return { net, hits };
}

function detectThemes(lower: string): ThemeTag[] {
  const scores: { theme: ThemeTag; hits: number }[] = [];
  for (const [theme, keywords] of Object.entries(THEME_KEYWORDS)) {
    let hits = 0;
    for (const kw of keywords) {
      hits += countOccurrences(lower, kw.toLowerCase());
    }
    if (hits > 0) scores.push({ theme: theme as ThemeTag, hits });
  }
  scores.sort((a, b) => b.hits - a.hits);
  const themes = scores.slice(0, 3).map((s) => s.theme);
  return themes.length > 0 ? themes : ["other"];
}

function labelFor(sentiment: number): SentimentLabel {
  if (sentiment <= -0.25) return "negative";
  if (sentiment <= -0.08) return "warning";
  if (sentiment < 0.15) return "neutral";
  return "positive";
}

export function analyzeCommentHeuristic(
  comment: string,
  scoreAvg: number | null
): CommentAnalysis {
  const lower = ` ${comment.toLowerCase()} `;
  const neg = matchWords(lower, ALL_NEGATIVE);
  const pos = matchWords(lower, POSITIVE_WORDS);

  const total = neg.hits + pos.hits;
  let sentiment = 0;
  if (total > 0) {
    sentiment = Math.max(-1, Math.min(1, (pos.net - neg.net) / 2.2));
  }

  const label = labelFor(sentiment);
  const themes = detectThemes(lower);

  // Contradiction: the words are clearly worse than the numbers given.
  const contradictory =
    scoreAvg != null && scoreAvg >= 3.5 && sentiment <= -0.15;

  const themeText = themes.filter((t) => t !== "other").join(", ");
  let note: string;
  if (label === "negative") {
    note = `Negative tone${themeText ? ` — themes: ${themeText}` : ""}.`;
  } else if (label === "warning") {
    note = `Mildly negative language${themeText ? ` about ${themeText}` : ""}.`;
  } else if (label === "positive") {
    note = `Positive tone${themeText ? ` — ${themeText}` : ""}.`;
  } else {
    note = "Neutral tone, no strong signals.";
  }
  if (contradictory) {
    note += ` Words read worse than the ${scoreAvg?.toFixed(1)}/5 scores — worth a follow-up.`;
  }

  return {
    sentiment: Math.round(sentiment * 100) / 100,
    label,
    themes,
    contradictory,
    note,
    source: "heuristic",
  };
}

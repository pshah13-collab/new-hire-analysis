// Provider-agnostic LLM client. Configure via environment variables:
//   AI_PROVIDER=none           (default — everything runs on heuristics)
//   AI_PROVIDER=openai         + OPENAI_API_KEY
//   AI_PROVIDER=anthropic      + ANTHROPIC_API_KEY
//   AI_MODEL=...               (optional override)
//
// Every AI feature treats `llmComplete` returning null as "fall back to
// the built-in heuristic version", so a missing key, a network error or a
// timeout never breaks the product.

export type AiProvider = "openai" | "anthropic" | "none";

export function aiProvider(): AiProvider {
  const configured = (process.env.AI_PROVIDER ?? "none").toLowerCase();
  if (configured === "openai" && process.env.OPENAI_API_KEY) return "openai";
  if (configured === "anthropic" && process.env.ANTHROPIC_API_KEY)
    return "anthropic";
  return "none";
}

export function aiEnabled(): boolean {
  return aiProvider() !== "none";
}

export function aiSourceLabel(): string {
  const p = aiProvider();
  if (p === "none") return "Built-in analysis";
  const model = process.env.AI_MODEL;
  return model ? `LLM (${model})` : `LLM (${p})`;
}

const TIMEOUT_MS = 25_000;

export async function llmComplete(
  system: string,
  user: string
): Promise<string | null> {
  const provider = aiProvider();
  if (provider === "none") return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    if (provider === "openai") {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
        },
        body: JSON.stringify({
          model: process.env.AI_MODEL ?? "gpt-4o-mini",
          temperature: 0.3,
          messages: [
            { role: "system", content: system },
            { role: "user", content: user },
          ],
        }),
        signal: controller.signal,
      });
      if (!res.ok) return null;
      const data = (await res.json()) as {
        choices?: { message?: { content?: string } }[];
      };
      return data.choices?.[0]?.message?.content ?? null;
    }

    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": process.env.ANTHROPIC_API_KEY ?? "",
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: process.env.AI_MODEL ?? "claude-3-5-haiku-latest",
        max_tokens: 1200,
        temperature: 0.3,
        system,
        messages: [{ role: "user", content: user }],
      }),
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      content?: { text?: string }[];
    };
    return data.content?.[0]?.text ?? null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// Extracts a JSON object/array from an LLM reply that may contain prose
// or markdown fences around the JSON.
export function parseJsonFromLlm<T>(text: string | null): T | null {
  if (!text) return null;
  const cleaned = text.replace(/```(?:json)?/g, "").trim();
  const start = cleaned.search(/[{[]/);
  if (start === -1) return null;
  const end = Math.max(
    cleaned.lastIndexOf("}"),
    cleaned.lastIndexOf("]")
  );
  if (end <= start) return null;
  try {
    return JSON.parse(cleaned.slice(start, end + 1)) as T;
  } catch {
    return null;
  }
}

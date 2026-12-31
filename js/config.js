/**
 * Centralized application configuration for Junior AI Workspace.
 * API keys are NEVER stored in client code; all requests route through
 * the Cloudflare Worker proxy configured below.
 */
export const DEFAULT_CONFIG = {
  workerUrl: "https://empty-dawn-fba7.ar804740.workers.dev/",
  firestoreEndpoint: "", // Optional: leave empty for zero-config localStorage persistence
  requestTimeoutMs: 30000,
  maxHistoryTurns: 12,
};

export const TAB_ORDER = ["junior", "modelA", "modelB"];

export const MODEL_TABS = {
  junior: {
    id: "junior",
    label: "Junior",
    accent: "blue",
    accentVar: "var(--accent-blue)",
    accentSoftVar: "var(--accent-blue-soft)",
    model: "openrouter/auto",
    systemPrompt:
      "You are Junior, a sharp, concise software engineering and general-purpose AI assistant. Give clear, structured, accurate answers.",
  },
  modelA: {
    id: "modelA",
    label: "Model A · Gemini",
    accent: "red",
    accentVar: "var(--accent-red)",
    accentSoftVar: "var(--accent-red-soft)",
    model: "google/gemini-2.0-flash-exp:free",
    systemPrompt:
      "You are Model A (Gemini). Provide analytical, step-by-step explanations with practical examples.",
  },
  modelB: {
    id: "modelB",
    label: "Model B · OpenRouter",
    accent: "green",
    accentVar: "var(--accent-green)",
    accentSoftVar: "var(--accent-green-soft)",
    model: "meta-llama/llama-3.3-70b-instruct:free",
    systemPrompt:
      "You are Model B. Offer an independent alternative perspective, highlighting trade-offs and edge cases.",
  },
};

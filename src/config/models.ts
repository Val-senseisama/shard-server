/**
 * LLM providers and model chains — the single place they're written down.
 *
 * Two things forced this shape:
 *
 *  1. On 2026-08-17 Groq decommissioned `llama-3.3-70b-versatile` and
 *     `llama-3.1-8b-instant`, taking quest creation down in production. The ids
 *     were hardcoded in three places, so the fix meant hunting them.
 *  2. Every model we can currently afford is on someone's free tier, and free
 *     tiers ration: Groq rejects large requests outright, OpenRouter's `:free`
 *     variants are best-effort and return 503 under load (observed on
 *     `z-ai/glm-5.2:free`, which failed every probe).
 *
 * So a tier is not one model — it's an ORDERED CHAIN. `Helpers/LLM.ts` walks it
 * and uses the first target that answers. One provider being rationed or down
 * degrades latency, not availability.
 *
 * Verify ids against the provider before editing; a model in the docs is not
 * necessarily one this account is entitled to:
 *   curl https://api.groq.com/openai/v1/models -H "Authorization: Bearer $GROQ_API_KEY"
 *   curl https://openrouter.ai/api/v1/models
 */

export type ProviderId = "groq" | "openrouter";

export interface ProviderConfig {
  baseURL: string;
  apiKeyEnv: string;
  /**
   * Groq speaks `max_completion_tokens`; OpenRouter speaks `max_tokens`. Both
   * are otherwise OpenAI-shaped, which is why one fetch client serves both.
   */
  maxTokensParam: "max_completion_tokens" | "max_tokens";
}

export const PROVIDERS: Record<ProviderId, ProviderConfig> = {
  groq: {
    baseURL: "https://api.groq.com/openai/v1",
    apiKeyEnv: "GROQ_API_KEY",
    maxTokensParam: "max_completion_tokens",
  },
  openrouter: {
    baseURL: "https://openrouter.ai/api/v1",
    apiKeyEnv: "OPENROUTER_API_KEY",
    maxTokensParam: "max_tokens",
  },
};

/**
 * `heavy` and `light` are the only model names the app uses. Call sites ask for
 * a capability, never a vendor — swapping providers is an edit here alone.
 */
export type ModelTier = "heavy" | "light" | "vision";

export interface ModelTarget {
  provider: ProviderId;
  model: string;
  /**
   * Ceiling for this target's output. Groq free rejects oversized requests with
   * "request too large" rather than truncating, so the cap is per-target, not
   * per-call — a call asking for more is clamped, not failed.
   */
  maxOutputTokens: number;
  /**
   * OpenRouter only. These models think before answering unless told not to,
   * and that thinking is billed and counts against the output cap.
   */
  effort?: "none" | "low";
}

/**
 * Paid first, free as the safety net (switched 2026-12-22). Groq's free tier
 * allows 8,000 tokens a minute across the whole account, so a handful of people
 * creating quests at once took AI down for everyone.
 *
 * OpenRouter prices per million tokens in/out, read from its API that day:
 *   anthropic/claude-haiku-5.5       $0.10 / $0.50
 *   openai/gpt-6-luna                $0.10 / $0.50
 *   deepseek/deepseek-v4-flash-0731  $0.06 / $0.18
 *
 * Each chain crosses vendors, so one company's outage isn't ours. Groq is last
 * because it still answers when the OpenRouter balance runs out.
 */
export const MODEL_CHAIN: Record<ModelTier, ModelTarget[]> = {
  heavy: [
    { provider: "openrouter", model: "anthropic/claude-haiku-5.5", maxOutputTokens: 8192, effort: "none" },
    { provider: "openrouter", model: "openai/gpt-6-luna", maxOutputTokens: 8192, effort: "none" },
    { provider: "groq", model: "openai/gpt-oss-120b", maxOutputTokens: 4096 },
  ],
  light: [
    { provider: "openrouter", model: "deepseek/deepseek-v4-flash-0731", maxOutputTokens: 4096, effort: "none" },
    { provider: "openrouter", model: "openai/gpt-6-luna", maxOutputTokens: 4096, effort: "none" },
    { provider: "groq", model: "openai/gpt-oss-20b", maxOutputTokens: 2048 },
  ],
  vision: [
    { provider: "openrouter", model: "anthropic/claude-haiku-5.5", maxOutputTokens: 4096, effort: "none" },
    { provider: "openrouter", model: "openai/gpt-6-luna", maxOutputTokens: 4096, effort: "none" },
    { provider: "openrouter", model: "google/gemma-4-31b-it:free", maxOutputTokens: 4096 },
  ],
};

/**
 * Fields only OpenRouter understands; Groq rejects unknown ones. Both the plain
 * and the streaming client must send these, so they live here.
 */
export const routingFields = (target: ModelTarget): Record<string, unknown> =>
  target.provider !== "openrouter"
    ? {}
    : {
        ...(target.effort ? { reasoning: { effort: target.effort } } : {}),
        // People write private things here. Skip hosts that may store them.
        provider: { data_collection: "deny" },
      };

/** What call sites pass as `model`. Resolved to a chain by Helpers/LLM.ts. */
export const HEAVY_MODEL: ModelTier = "heavy";
export const LIGHT_MODEL: ModelTier = "light";
export const VISION_MODEL: ModelTier = "vision";



import OpenAI from "openai"
import { getLanguage, type LanguageCode, type OwnKey } from "../../shared/types"
import { describeOwnKeyError, PLAIN_BOX, reasoningFor, type SecretBox } from "./ownKey"
import type { SettingsStore } from "./settings"
import { t } from "../../shared/i18n"

export interface LlmMessage {
  role: "system" | "user" | "assistant"
  content: string
}

export interface LlmResult {
  text: string
  tokens: number
}

/** What a request is for (kept for logging and future per-task models). */
export type LlmTask = "answer" | "auto" | "suggest" | "vision" | "report"

interface Route {
  client: OpenAI
  model: string
  own: OwnKey
}

/** Thrown when no AI is set up yet; worded for the person in the interface language. */
export class NoAiConfiguredError extends Error {
  readonly ownKey = true
  constructor() {
    super(t("No AI is set up yet. Add your own API key (Claude, OpenAI) or Ollama: tray menu, \"Use your own API key…\"."))
  }
}

/**
 * Chat and vision straight to the user's own OpenAI-compatible endpoint (Claude, OpenAI, OpenRouter or a local
 * Ollama). There is no Meetingly server in between: without an endpoint, AI requests fail with NoAiConfiguredError.
 */
export class Llm {
  private own: { signature: string; client: OpenAI } | null = null

  constructor(
    private readonly settings: Pick<SettingsStore, "get">,
    private readonly box: SecretBox = PLAIN_BOX
  ) {}

  languageInstruction(code?: LanguageCode): string {
    return getLanguage(code ?? this.settings.get().outputLanguage).instruction
  }

  /** Read per request: the own key can be set or removed at any time. */
  private route(_task: LlmTask): Route {
    const own = this.settings.get().ownKey
    if (!own) throw new NoAiConfiguredError()
    const key = own.key ? this.box.decrypt(own.key) : ""
    const signature = `${own.baseUrl}
${key}`
    if (this.own?.signature !== signature) {
      this.own = { signature, client: new OpenAI({ apiKey: key || "none", baseURL: own.baseUrl, maxRetries: 1, timeout: 90_000 }) }
    }
    return { client: this.own.client, model: own.model, own }
  }

  /** Chat completion; streams through `onChunk` when provided. */
  async chat(messages: LlmMessage[], onChunk?: (delta: string) => void, task: LlmTask = "answer"): Promise<LlmResult> {
    const route = this.route(task)
    const params = { model: route.model, messages, ...reasoningFor(route.model) }
    try {
      if (!onChunk) {
        const res = await route.client.chat.completions.create(params)
        return { text: res.choices[0]?.message?.content ?? "", tokens: res.usage?.total_tokens ?? 0 }
      }
      const stream = await route.client.chat.completions.create(
        { ...params, stream: true, stream_options: { include_usage: true } }
      )
      let text = ""
      let tokens = 0
      for await (const chunk of stream) {
        const delta = chunk.choices[0]?.delta?.content
        if (delta) {
          text += delta
          onChunk(delta)
        }
        if (chunk.usage?.total_tokens) tokens = chunk.usage.total_tokens
      }
      return { text, tokens }
    } catch (err) {
      throw describeOwnKeyError(err, route.own)
    }
  }

  /** Describe a JPEG screenshot. */
  async vision(base64Jpeg: string, prompt: string, system?: string): Promise<LlmResult> {
    const route = this.route("vision")
    try {
      const res = await route.client.chat.completions.create(
        {
          model: route.model,
          ...reasoningFor(route.model),
          messages: [
            ...(system ? [{ role: "system" as const, content: system }] : []),
            {
              role: "user",
              content: [
                { type: "text", text: prompt },
                { type: "image_url", image_url: { url: `data:image/jpeg;base64,${base64Jpeg}` } }
              ]
            }
          ]
        }
      )
      return { text: res.choices[0]?.message?.content ?? "", tokens: res.usage?.total_tokens ?? 0 }
    } catch (err) {
      throw describeOwnKeyError(err, route.own)
    }
  }
}

/** Turn AI failures into something a person can act on. */
export function describeLlmError(err: unknown): string {
  // Errors from the user's own endpoint are already worded (see describeOwnKeyError).
  if (err instanceof Error) return err.message
  return String(err)
}

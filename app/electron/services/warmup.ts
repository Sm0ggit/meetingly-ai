import type { OwnKey } from "../../shared/types"

/** How long Ollama keeps the model in memory after the warm-up (and after every answer, Ollama's own rule aside). */
export const WARM_KEEP_ALIVE = "2h"

/**
 * Ollama's native endpoint for a configured OpenAI-compatible base URL, or null when the endpoint is not a local
 * Ollama (cloud providers need no warm-up, and must never get this request).
 */
export function ollamaWarmupUrl(baseUrl: string): string | null {
  let url: URL
  try {
    url = new URL(baseUrl)
  } catch {
    return null
  }
  const local = url.hostname === "localhost" || url.hostname === "127.0.0.1" || url.hostname === "[::1]"
  if (!local || url.port !== "11434") return null
  return `${url.protocol}//${url.host}/api/generate`
}

/**
 * Loads the local model into memory before the first question: the first load can take minutes on a GPU
 * (shaders, weights from disk), far too long in the middle of an interview. Never throws.
 */
export async function warmUpLocalModel(own: Pick<OwnKey, "baseUrl" | "model"> | null, fetchImpl: typeof fetch = fetch): Promise<boolean> {
  if (!own) return false
  const url = ollamaWarmupUrl(own.baseUrl)
  if (!url) return false
  try {
    const res = await fetchImpl(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: own.model, keep_alive: WARM_KEEP_ALIVE }),
      signal: AbortSignal.timeout(10 * 60_000)
    })
    return res.ok
  } catch {
    return false
  }
}

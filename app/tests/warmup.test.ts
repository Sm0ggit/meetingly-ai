import { describe, expect, it } from "vitest"
import { ollamaWarmupUrl, warmUpLocalModel } from "../electron/services/warmup"

describe("ollamaWarmupUrl", () => {
  it("points a local Ollama at its native generate endpoint", () => {
    expect(ollamaWarmupUrl("http://localhost:11434/v1")).toBe("http://localhost:11434/api/generate")
    expect(ollamaWarmupUrl("http://127.0.0.1:11434/v1/")).toBe("http://127.0.0.1:11434/api/generate")
  })

  it("leaves cloud providers and other ports alone", () => {
    expect(ollamaWarmupUrl("https://api.anthropic.com/v1")).toBeNull()
    expect(ollamaWarmupUrl("https://api.openai.com/v1")).toBeNull()
    expect(ollamaWarmupUrl("http://localhost:1234/v1")).toBeNull()
    expect(ollamaWarmupUrl("not a url")).toBeNull()
  })
})

describe("warmUpLocalModel", () => {
  it("asks Ollama to load the model and keep it", async () => {
    const calls: { url: string; body: unknown }[] = []
    const fake = (async (url: string, init: RequestInit) => {
      calls.push({ url, body: JSON.parse(String(init.body)) })
      return new Response("{}")
    }) as unknown as typeof fetch
    expect(await warmUpLocalModel({ baseUrl: "http://localhost:11434/v1", model: "qwen2.5:7b" }, fake)).toBe(true)
    expect(calls).toEqual([{ url: "http://localhost:11434/api/generate", body: { model: "qwen2.5:7b", keep_alive: "2h" } }])
  })

  it("sends nothing for cloud providers or without an AI, and never throws", async () => {
    let called = false
    const fake = (async () => ((called = true), new Response("{}"))) as unknown as typeof fetch
    expect(await warmUpLocalModel({ baseUrl: "https://api.anthropic.com/v1", model: "claude" }, fake)).toBe(false)
    expect(await warmUpLocalModel(null, fake)).toBe(false)
    expect(called).toBe(false)
    const failing = (async () => { throw new Error("down") }) as unknown as typeof fetch
    expect(await warmUpLocalModel({ baseUrl: "http://localhost:11434/v1", model: "x" }, failing)).toBe(false)
  })
})

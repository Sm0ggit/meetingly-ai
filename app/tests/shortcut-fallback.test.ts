import { describe, expect, it } from "vitest"
import { registerWithFallbacks } from "../electron/shortcutFallback"
import { DEFAULT_SHORTCUTS, type ShortcutAction } from "../shared/types"

const ACTIONS = Object.keys(DEFAULT_SHORTCUTS) as ShortcutAction[]

describe("registerWithFallbacks", () => {
  it("registers everything as chosen when no key is taken", () => {
    const seen: string[] = []
    const out = registerWithFallbacks(DEFAULT_SHORTCUTS, ACTIONS, (_a, k) => (seen.push(k), true))
    expect(out).toEqual({ failed: [], fallbacks: {} })
    expect(seen).toHaveLength(ACTIONS.length)
  })

  it("falls back to the Ctrl+Alt variant when another app owns the key", () => {
    const busy = new Set(["CommandOrControl+Shift+C"])
    const out = registerWithFallbacks(DEFAULT_SHORTCUTS, ACTIONS, (_a, k) => !busy.has(k))
    expect(out.fallbacks).toEqual({ chat: "CommandOrControl+Alt+C" })
    expect(out.failed).toEqual([])
  })

  it("reports the action when the fallback is taken too", () => {
    const busy = new Set(["CommandOrControl+Shift+C", "CommandOrControl+Alt+C"])
    const out = registerWithFallbacks(DEFAULT_SHORTCUTS, ACTIONS, (_a, k) => !busy.has(k))
    expect(out.failed).toEqual(["chat"])
    expect(out.fallbacks).toEqual({})
  })

  it("never falls back onto a key another action already uses", () => {
    const shortcuts = { ...DEFAULT_SHORTCUTS, chat: "CommandOrControl+Shift+C", listen: "CommandOrControl+Alt+C" }
    const out = registerWithFallbacks(shortcuts, ACTIONS, (_a, k) => k !== "CommandOrControl+Shift+C")
    expect(out.failed).toEqual(["chat"])
  })
})

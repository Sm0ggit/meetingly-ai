import { LEGACY_DEFAULT_SHORTCUTS, type ShortcutAction, type Shortcuts } from "../shared/types"

export interface RegisterOutcome {
  /** Actions with no working key at all (neither the chosen one nor a fallback). */
  failed: ShortcutAction[]
  /** Actions whose chosen key belongs to another app, and the key used instead. */
  fallbacks: Partial<Shortcuts>
}

/**
 * Registers every shortcut. When another app already owns a key (Windows gives each chord to one app only), the
 * action falls back to its Ctrl+Alt variant, the old default, so it still works; the panel says which key is in use.
 * None of these Ctrl+Alt chords is an AltGr character on a German keyboard.
 */
export function registerWithFallbacks(
  shortcuts: Shortcuts,
  actions: readonly ShortcutAction[],
  tryRegister: (action: ShortcutAction, accelerator: string) => boolean
): RegisterOutcome {
  const failed: ShortcutAction[] = []
  const fallbacks: Partial<Shortcuts> = {}
  const taken = new Set(actions.map((a) => shortcuts[a]?.trim()).filter(Boolean).map((k) => k!.toLowerCase()))
  for (const action of actions) {
    const accelerator = shortcuts[action]?.trim()
    if (!accelerator) continue
    if (tryRegister(action, accelerator)) continue
    const fallback = LEGACY_DEFAULT_SHORTCUTS[action]
    const usable = fallback && fallback.toLowerCase() !== accelerator.toLowerCase() && !taken.has(fallback.toLowerCase())
    if (usable && tryRegister(action, fallback)) {
      fallbacks[action] = fallback
      taken.add(fallback.toLowerCase())
      console.warn(`[shortcuts] ${action}: ${accelerator} is taken, using ${fallback}`)
      continue
    }
    failed.push(action)
    console.warn(`[shortcuts] could not register ${action} = ${accelerator}`)
  }
  return { failed, fallbacks }
}

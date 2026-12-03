// The theme (spec section 5.1): it follows the system's `prefers-color-scheme` unless the person
// chose Light or Dark, a choice remembered in this browser only. The theme is `data-theme` on
// <html>, which `tokens.css` reads. The inline script in `index.html` applies the same rules before
// the first paint; `theme.test.ts` runs it against these.

export type ThemeChoice = 'system' | 'light' | 'dark'
export type Theme = 'light' | 'dark'

export const THEME_STORAGE_KEY = 'confidential-lending:theme'

/** A stored choice; anything this build does not know, or nothing, is `system`. */
export function parseThemeChoice(stored: string | null): ThemeChoice {
  return stored === 'light' || stored === 'dark' || stored === 'system' ? stored : 'system'
}

export function resolveTheme(choice: ThemeChoice, systemDark: boolean): Theme {
  if (choice === 'system') return systemDark ? 'dark' : 'light'
  return choice
}

/** What the controller needs from the page, so tests can give it fakes. */
export interface ThemeEnv {
  /** localStorage; null where there is none. Its calls may throw. */
  storage: Pick<Storage, 'getItem' | 'setItem'> | null
  /** matchMedia('(prefers-color-scheme: dark)') */
  systemDark: { matches: boolean; addEventListener(type: 'change', listener: () => void): void }
  root: { dataset: DOMStringMap }
  /** Calls `listener` with the key another tab wrote. */
  onStorage(listener: (key: string | null) => void): void
}

export interface ThemeController {
  getChoice(): ThemeChoice
  /** Applies `choice` now and remembers it; a storage that refuses only loses the memory. */
  setChoice(choice: ThemeChoice): void
  /** Calls `listener` whenever the choice changes; returns the call that stops it. */
  subscribe(listener: () => void): () => void
}

/**
 * Applies the stored choice to `env.root`, then keeps it applied: on a choice made here, on a
 * system change while the choice is `system`, and on a choice another tab stored.
 */
export function createThemeController(env: ThemeEnv): ThemeController {
  const listeners = new Set<() => void>()

  const readStored = (): ThemeChoice => {
    try {
      return parseThemeChoice(env.storage?.getItem(THEME_STORAGE_KEY) ?? null)
    } catch {
      return 'system'
    }
  }

  let choice = readStored()

  const apply = () => {
    env.root.dataset.theme = resolveTheme(choice, env.systemDark.matches)
  }
  const announce = () => {
    for (const listener of listeners) listener()
  }

  apply()
  env.systemDark.addEventListener('change', () => {
    if (choice === 'system') apply()
  })
  env.onStorage(key => {
    if (key !== THEME_STORAGE_KEY && key !== null) return
    choice = readStored()
    apply()
    announce()
  })

  return {
    getChoice: () => choice,
    setChoice(next) {
      choice = next
      try {
        env.storage?.setItem(THEME_STORAGE_KEY, next)
      } catch {
        // Not remembered; it still holds for this page.
      }
      apply()
      announce()
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}

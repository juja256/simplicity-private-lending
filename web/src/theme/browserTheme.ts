// The theme controller over this page's window, and the hook the switch reads it through.
import { useSyncExternalStore } from 'react'

import { createThemeController, type ThemeChoice, type ThemeController } from './theme'

let controller: ThemeController | null = null

/** localStorage, or null where reading the property itself throws (site data blocked). */
function pageStorage(): Storage | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

/** The page's controller, created on the first call; `main.tsx` calls it before the app mounts. */
export function startTheme(): ThemeController {
  controller ??= createThemeController({
    storage: pageStorage(),
    systemDark: window.matchMedia('(prefers-color-scheme: dark)'),
    root: document.documentElement,
    onStorage: listener => window.addEventListener('storage', event => listener(event.key)),
  })
  return controller
}

/** The theme choice, and the call that changes it. */
export function useThemeChoice(): [ThemeChoice, (choice: ThemeChoice) => void] {
  const theme = startTheme()
  const choice = useSyncExternalStore(theme.subscribe, theme.getChoice)
  return [choice, theme.setChoice]
}

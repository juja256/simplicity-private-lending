import fs from 'node:fs'

import { describe, expect, it, vi } from 'vitest'

import {
  createThemeController,
  parseThemeChoice,
  resolveTheme,
  THEME_STORAGE_KEY,
  type ThemeChoice,
  type ThemeEnv,
} from './theme'

/** An in-memory storage that can be told to refuse reads or writes, as a blocked one does. */
function fakeStorage(initial: string | null = null) {
  const values = new Map<string, string>()
  if (initial !== null) values.set(THEME_STORAGE_KEY, initial)
  const storage = {
    failReads: false,
    failWrites: false,
    values,
    getItem(key: string) {
      if (storage.failReads) throw new DOMException('denied', 'SecurityError')
      return values.get(key) ?? null
    },
    setItem(key: string, value: string) {
      if (storage.failWrites) throw new DOMException('full', 'QuotaExceededError')
      values.set(key, value)
    },
  }
  return storage
}

function fakeEnv(options: { stored?: string | null; systemDark?: boolean; noStorage?: boolean }) {
  const storage = fakeStorage(options.stored ?? null)
  const changeListeners: (() => void)[] = []
  const storageListeners: ((key: string | null) => void)[] = []
  const systemDark = {
    matches: options.systemDark ?? false,
    addEventListener: (_type: 'change', listener: () => void) => changeListeners.push(listener),
  }
  const root = { dataset: {} as DOMStringMap }
  const env: ThemeEnv = {
    storage: options.noStorage ? null : storage,
    systemDark,
    root,
    onStorage: listener => storageListeners.push(listener),
  }
  return {
    env,
    storage,
    root,
    /** The OS switches theme. */
    setSystemDark(dark: boolean) {
      systemDark.matches = dark
      for (const listener of changeListeners) listener()
    },
    /** Another tab writes `key`. */
    otherTabWrote(key: string | null) {
      for (const listener of storageListeners) listener(key)
    },
  }
}

describe('parseThemeChoice', () => {
  it('takes the three choices as they are', () => {
    for (const choice of ['light', 'dark', 'system'] as const) {
      expect(parseThemeChoice(choice)).toBe(choice)
    }
  })

  it('reads anything else as system', () => {
    for (const stored of [null, '', 'Dark', 'blue']) expect(parseThemeChoice(stored)).toBe('system')
  })
})

describe('resolveTheme', () => {
  it('follows the system on system only', () => {
    expect(resolveTheme('system', false)).toBe('light')
    expect(resolveTheme('system', true)).toBe('dark')
    expect(resolveTheme('light', false)).toBe('light')
    expect(resolveTheme('light', true)).toBe('light')
    expect(resolveTheme('dark', false)).toBe('dark')
    expect(resolveTheme('dark', true)).toBe('dark')
  })
})

describe('createThemeController', () => {
  it('starts with the stored choice applied', () => {
    const { env, root } = fakeEnv({ stored: 'dark', systemDark: false })
    const controller = createThemeController(env)
    expect(controller.getChoice()).toBe('dark')
    expect(root.dataset.theme).toBe('dark')
  })

  it('follows the system when storage throws', () => {
    for (const systemDark of [false, true]) {
      const { env, storage, root } = fakeEnv({ stored: 'light', systemDark })
      storage.failReads = true
      const controller = createThemeController(env)
      expect(controller.getChoice()).toBe('system')
      expect(root.dataset.theme).toBe(systemDark ? 'dark' : 'light')
    }
  })

  it('works with no storage at all', () => {
    const { env, root } = fakeEnv({ noStorage: true, systemDark: false })
    const controller = createThemeController(env)
    expect(controller.getChoice()).toBe('system')
    expect(root.dataset.theme).toBe('light')
    controller.setChoice('dark')
    expect(controller.getChoice()).toBe('dark')
    expect(root.dataset.theme).toBe('dark')
  })

  it('applies, stores and announces a choice', () => {
    const { env, storage, root } = fakeEnv({ systemDark: true })
    const controller = createThemeController(env)
    const listener = vi.fn()
    controller.subscribe(listener)
    controller.setChoice('light')
    expect(storage.values.get(THEME_STORAGE_KEY)).toBe('light')
    expect(root.dataset.theme).toBe('light')
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('keeps a choice the storage refuses', () => {
    const { env, storage, root } = fakeEnv({ systemDark: true })
    storage.failWrites = true
    const controller = createThemeController(env)
    controller.setChoice('light')
    expect(controller.getChoice()).toBe('light')
    expect(root.dataset.theme).toBe('light')
  })

  it('follows a system change on System only', () => {
    const system = fakeEnv({ systemDark: false })
    createThemeController(system.env)
    system.setSystemDark(true)
    expect(system.root.dataset.theme).toBe('dark')

    const light = fakeEnv({ stored: 'light', systemDark: false })
    createThemeController(light.env)
    light.setSystemDark(true)
    expect(light.root.dataset.theme).toBe('light')
  })

  it("follows another tab's choice", () => {
    const { env, storage, root, otherTabWrote } = fakeEnv({ systemDark: false })
    const controller = createThemeController(env)
    const listener = vi.fn()
    controller.subscribe(listener)
    storage.values.set(THEME_STORAGE_KEY, 'dark')
    otherTabWrote(THEME_STORAGE_KEY)
    expect(controller.getChoice()).toBe('dark')
    expect(root.dataset.theme).toBe('dark')
    expect(listener).toHaveBeenCalled()
  })

  it('stops announcing to a listener that unsubscribed', () => {
    const { env } = fakeEnv({})
    const controller = createThemeController(env)
    const listener = vi.fn()
    const unsubscribe = controller.subscribe(listener)
    unsubscribe()
    controller.setChoice('dark')
    expect(listener).not.toHaveBeenCalled()
  })
})

describe('the pre-paint script in index.html', () => {
  const html = fs.readFileSync(new URL('../../index.html', import.meta.url), 'utf8')
  const body = /<script data-theme-boot>([\s\S]*?)<\/script>/.exec(html)?.[1] ?? ''

  /** Runs the script against a fake page; returns the theme it set on <html>. */
  function run(storage: { getItem(key: string): string | null }, systemDark: boolean) {
    const document = { documentElement: { dataset: {} as DOMStringMap } }
    const matchMedia = (query: string) => ({
      matches: query === '(prefers-color-scheme: dark)' && systemDark,
    })
    new Function('localStorage', 'matchMedia', 'document', body)(storage, matchMedia, document)
    return document.documentElement.dataset.theme
  }

  it('reads the key the module writes', () => {
    expect(body).toContain(THEME_STORAGE_KEY)
  })

  it('agrees with the module', () => {
    for (const stored of [null, 'light', 'dark', 'system', 'blue']) {
      for (const systemDark of [false, true]) {
        const storage = fakeStorage(stored)
        expect(run(storage, systemDark), `${stored}, systemDark ${systemDark}`).toBe(
          resolveTheme(parseThemeChoice(stored), systemDark),
        )
      }
    }
  })

  it('follows the system when storage throws', () => {
    for (const systemDark of [false, true]) {
      const storage = fakeStorage('light')
      storage.failReads = true
      const expected: ThemeChoice = 'system'
      expect(run(storage, systemDark)).toBe(resolveTheme(expected, systemDark))
    }
  })
})

"use client"

import { createContext, useCallback, useContext, useEffect, useSyncExternalStore } from "react"

type Theme = "system" | "light" | "dark"

interface ThemeContextType {
  theme: Theme
  setTheme: (theme: Theme) => void
  resolvedTheme: "light" | "dark"
}

const ThemeContext = createContext<ThemeContextType>({
  theme: "system",
  setTheme: () => {},
  resolvedTheme: "dark",
})

const THEME_KEY = "spicikles_theme"

/** Announced in this tab when the choice changes here. */
const THEME_EVENT = "spicikles-theme-change"

/**
 * The chosen theme lives in localStorage, so it is read as an external
 * store rather than mirrored into React state by an effect.
 *
 * That is what `useSyncExternalStore` is for: the server renders
 * "system" and the browser reconciles to the stored choice as soon as it
 * hydrates - with no effect, no second render pass, and no window in
 * which the server and the browser disagree about what to paint. An
 * effect that copied localStorage into state did all three badly: it
 * updated React state synchronously from inside an effect, which forces
 * a second render pass before the browser paints, and it left the
 * context holding "system" until that pass happened.
 */
function subscribeToTheme(onStoreChange: () => void) {
  // "storage" fires in the other tabs; the custom event fires in this one.
  window.addEventListener("storage", onStoreChange)
  window.addEventListener(THEME_EVENT, onStoreChange)
  return () => {
    window.removeEventListener("storage", onStoreChange)
    window.removeEventListener(THEME_EVENT, onStoreChange)
  }
}

function readTheme(): Theme {
  const saved = localStorage.getItem(THEME_KEY)
  return saved === "light" || saved === "dark" ? saved : "system"
}

/** The server has no localStorage and no OS scheme to read. */
function readServerTheme(): Theme {
  return "system"
}

/** The OS colour scheme, read the same way. */
function subscribeToScheme(onStoreChange: () => void) {
  const mq = window.matchMedia("(prefers-color-scheme: dark)")
  mq.addEventListener("change", onStoreChange)
  return () => mq.removeEventListener("change", onStoreChange)
}

function readScheme(): boolean {
  return window.matchMedia("(prefers-color-scheme: dark)").matches
}

/**
 * The server renders `<html class="dark">`, so the hydration render has
 * to resolve to the same thing or React would report a mismatch. The
 * browser reconciles to the real scheme immediately afterwards.
 */
function readServerScheme(): boolean {
  return true
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const theme = useSyncExternalStore(subscribeToTheme, readTheme, readServerTheme)
  const prefersDark = useSyncExternalStore(subscribeToScheme, readScheme, readServerScheme)

  const resolvedTheme: "light" | "dark" =
    theme === "system" ? (prefersDark ? "dark" : "light") : theme

  /**
   * The DOM side of the theme: the colour class on <html> and the
   * theme-color meta tag.
   *
   * It touches no React state, so it can be called from an effect without
   * forcing a second render pass.
   */
  const applyThemeToDom = useCallback((resolved: "light" | "dark") => {
    const root = document.documentElement
    root.classList.remove("light", "dark")
    root.classList.add(resolved)

    // Keep the PWA theme-color meta tag in sync with the active theme so
    // the Android status bar and navigation bar match the UI theme rather
    // than the server-rendered value. The server emits two media-qualified
    // tags (one per colour scheme); the browser picks whichever matches the
    // OS. That is wrong once the user picks light or dark explicitly, so
    // the FIRST tag becomes unconditional and carries the app's actual
    // theme colour.
    //
    // The second tag is deliberately NOT removed from the document. React
    // rendered it and still owns it: removing it out from under React left
    // the reconciler holding a detached node, and its next unmount tried
    // `node.parentNode.removeChild(node)` on a node whose parent was already
    // gone — "Cannot read properties of null (reading 'removeChild')", which
    // took the whole page down with it. Instead the tag is neutralised with
    // a media query that can never match, so exactly one effective
    // theme-color remains and React's tree stays intact.
    const themeColorMap = { dark: "#090909", light: "#F8F7F4" }
    const color = themeColorMap[resolved]
    const metas = Array.from(
      document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]'),
    )
    if (metas.length === 0) {
      const el = document.createElement("meta")
      el.name = "theme-color"
      el.content = color
      document.head.appendChild(el)
    } else {
      metas.forEach((meta, i) => {
        if (i === 0) {
          meta.removeAttribute("media")
          meta.setAttribute("content", color)
        } else {
          // Never matches, so this tag is inert — but it stays in the DOM
          // because React owns it.
          meta.setAttribute("media", "not all")
        }
      })
    }
  }, [])

  const setTheme = useCallback(
    (newTheme: Theme) => {
      localStorage.setItem(THEME_KEY, newTheme)
      // Apply it to the DOM straight away, so the choice takes effect in
      // the same frame the operator made it. The store notification below
      // is what brings React's own copy of the theme up to date.
      const resolved =
        newTheme === "system" ? (readScheme() ? "dark" : "light") : newTheme
      applyThemeToDom(resolved)
      window.dispatchEvent(new Event(THEME_EVENT))
    },
    [applyThemeToDom],
  )

  // Paint the resolved theme onto the document. This is the only effect
  // the provider needs: it writes to the DOM and reads nothing from
  // React's state.
  useEffect(() => {
    applyThemeToDom(resolvedTheme)
  }, [resolvedTheme, applyThemeToDom])

  return (
    <ThemeContext.Provider value={{ theme, setTheme, resolvedTheme }}>
      {children}
    </ThemeContext.Provider>
  )
}

export const useTheme = () => useContext(ThemeContext)

"use client"

import { createContext, useCallback, useContext, useEffect, useState } from "react"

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

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<Theme>("system")
  const [resolvedTheme, setResolvedTheme] = useState<"light" | "dark">("dark")

  const applyTheme = useCallback((t: Theme) => {
    const root = document.documentElement
    let resolved: "light" | "dark"
    if (t === "system") {
      resolved = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"
    } else {
      resolved = t
    }
    root.classList.remove("light", "dark")
    root.classList.add(resolved)
    setResolvedTheme(resolved)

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

  const setTheme = (newTheme: Theme) => {
    setThemeState(newTheme)
    localStorage.setItem("spicikles_theme", newTheme)
    applyTheme(newTheme)
  }

  // Restore the persisted choice once.
  useEffect(() => {
    const saved = localStorage.getItem("spicikles_theme") as Theme | null
    const initial = saved || "system"
    setThemeState(initial)
    applyTheme(initial)
  }, [applyTheme])

  // Re-subscribe whenever the choice changes so the handler closes over the
  // current theme. With the old empty deps the handler kept the value captured
  // at mount ("system"), so an OS scheme change could override an explicit
  // light/dark choice the user made later.
  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)")
    const handler = () => {
      if (theme === "system") applyTheme("system")
    }
    mq.addEventListener("change", handler)
    return () => mq.removeEventListener("change", handler)
  }, [theme, applyTheme])

  return (
    <ThemeContext.Provider value={{ theme, setTheme, resolvedTheme }}>
      {children}
    </ThemeContext.Provider>
  )
}

export const useTheme = () => useContext(ThemeContext)

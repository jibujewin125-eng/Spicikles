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

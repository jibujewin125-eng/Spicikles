"use client"

import { useState } from "react"
import { useTheme } from "@/components/ThemeProvider"
import { api } from "@/lib/api"
import { Select, SelectTrigger, SelectContent, SelectItem, SelectValue } from "@/components/ui/select"
import { Label } from "@/components/ui/label"
import { toast } from "sonner"

const themes = ["system", "light", "dark"] as const

export default function AppearanceSettings() {
  const { theme, setTheme } = useTheme()
  const [language, setLanguage] = useState("en")
  const [currency, setCurrency] = useState("INR")
  const [units, setUnits] = useState("kg")

  const handleThemeChange = async (t: typeof theme) => {
    setTheme(t)
    try {
      await api.patch("/settings/user", { theme: t, language, currency, units })
      toast.success("Appearance updated")
    } catch {
      toast.error("Failed to save appearance")
    }
  }

  const handleSelectChange = async (field: string, value: string) => {
    if (field === "language") setLanguage(value)
    if (field === "currency") setCurrency(value)
    if (field === "units") setUnits(value)
    try {
      await api.patch("/settings/user", {
        theme,
        language: field === "language" ? value : language,
        currency: field === "currency" ? value : currency,
        units: field === "units" ? value : units,
      })
      toast.success("Appearance updated")
    } catch {
      toast.error("Failed to save appearance")
    }
  }

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <Label>Theme</Label>
        <div className="flex gap-2">
          {themes.map((t) => (
            <button
              key={t}
              onClick={() => handleThemeChange(t)}
              className={`px-4 py-2 rounded-md border text-sm capitalize transition-colors ${
                theme === t
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-background text-foreground border-border hover:bg-muted"
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label>Language</Label>
          <Select value={language} onValueChange={(v) => handleSelectChange("language", v)}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="en">English</SelectItem></SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label>Currency</Label>
          <Select value={currency} onValueChange={(v) => handleSelectChange("currency", v)}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="INR">INR (₹)</SelectItem></SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label>Units</Label>
          <Select value={units} onValueChange={(v) => handleSelectChange("units", v)}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="kg">Kilograms</SelectItem>
              <SelectItem value="quintal">Quintal</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
    </div>
  )
}

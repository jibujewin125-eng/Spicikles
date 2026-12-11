"use client"

import { useEffect, useState } from "react"
import { api } from "@/lib/api"
import { useAuth } from "@/lib/auth"
import { Progress } from "@/components/ui/progress"
import { Check, ArrowRight } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { cn } from "@/lib/utils"
import type { SettingsSection } from "./SettingsNav"

interface CompletenessItem {
  label: string
  done: boolean
  section: SettingsSection
}

interface ProfileCompletenessProps {
  onNavigate: (s: SettingsSection) => void
  className?: string
}

export default function ProfileCompleteness({ onNavigate, className }: ProfileCompletenessProps) {
  const { user } = useAuth()
  const [items, setItems] = useState<CompletenessItem[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!user) return
    let cancelled = false

    async function check() {
      const result: CompletenessItem[] = []

      // Always check these from user object
      result.push({ label: "Name", done: !!user!.name, section: "profile" })
      result.push({ label: "Email", done: !!user!.email, section: "profile" })

      // Check settings from API
      try {
        const settings = await api.get<any>("/settings/user")
        result.push({ label: "Trading preferences", done: !!(settings.preferred_unit && settings.preferred_payment_method), section: "trading" })
      } catch {
        result.push({ label: "Trading preferences", done: false, section: "trading" })
      }

      try {
        const sec = await api.get<any>("/auth/security-status")
        result.push({ label: "Password changed recently", done: sec.password_cooldown_remaining !== null || false, section: "password" })
      } catch {
        result.push({ label: "Password changed recently", done: false, section: "password" })
      }

      if (!cancelled) {
        setItems(result)
        setLoading(false)
      }
    }

    check()
    return () => { cancelled = true }
  }, [user])

  if (loading || items.length === 0) return null

  const done = items.filter(i => i.done).length
  const pct = Math.round((done / items.length) * 100)
  const missing = items.filter(i => !i.done)
  const isComplete = missing.length === 0

  return (
    <Card className={cn("overflow-hidden transition-all duration-300", className)}>
      <CardContent className="space-y-3 p-4">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium text-foreground">Profile completeness</span>
          <span className={cn("text-xs font-semibold", isComplete ? "text-brand-text" : "text-muted-foreground")}>
            {pct}%
          </span>
        </div>
        <Progress value={pct} className="h-2" />
        {missing.length > 0 ? (
          <div className="space-y-1.5 pt-1">
            {missing.map((item) => (
              <button
                key={item.label}
                onClick={() => onNavigate(item.section)}
                className={cn(
                  "flex items-center gap-2 text-xs text-muted-foreground hover:text-primary transition-colors w-full text-left group",
                  "px-2 py-1.5 rounded-lg hover:bg-muted/50",
                )}
              >
                <ArrowRight className="h-3 w-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                <span>Add {item.label.toLowerCase()}</span>
              </button>
            ))}
          </div>
        ) : (
          <div className="pt-1 animate-in">
            <p className="text-xs text-brand-text flex items-center gap-1">
              <Check className="h-3 w-3" /> Profile is complete
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
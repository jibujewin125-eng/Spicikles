"use client"

import { useEffect, useState, useCallback } from "react"
import { useAuth } from "@/lib/auth"
import { api } from "@/lib/api"
import { Switch } from "@/components/ui/switch"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import { toast } from "sonner"
import { useSettingsDraft } from "./useSettingsDraft"

interface Prefs {
  push_enabled: boolean
  email_enabled: boolean
  sound_enabled: boolean
  per_type: Record<string, boolean>
}

const NOTIFICATION_TYPES = [
  { key: "new_bid", label: "New bid", group: "Marketplace" },
  { key: "bid_accepted", label: "Bid accepted/rejected", group: "Marketplace" },
  { key: "counter_offer", label: "Counter-offer", group: "Marketplace" },
  { key: "transaction_update", label: "Transaction update", group: "Marketplace" },
  { key: "new_message", label: "New message", group: "Messages" },
  { key: "security_alert", label: "Login/security alerts", group: "Security" },
  { key: "recovery_request", label: "Account recovery requests", group: "Security" },
  { key: "system_announcement", label: "System announcements", group: "General" },
]

const INITIAL_PREFS: Prefs = { push_enabled: true, email_enabled: true, sound_enabled: true, per_type: {} }

export default function NotificationSettings() {
  const { user } = useAuth()
  const [prefs, setPrefs] = useState<Prefs>(INITIAL_PREFS)
  const [saving, setSaving] = useState(false)

  const { saveDraft, clearDraft } = useSettingsDraft<Prefs>({
    sectionKey: "notifications",
    initialData: INITIAL_PREFS,
    onDataChange: (data) => setPrefs(data),
  })

  const fetchPrefs = useCallback(async () => {
    try {
      const data = await api.get<any>("/notifications/preferences")
      setPrefs({
        push_enabled: data.push_enabled ?? true,
        email_enabled: data.email_enabled ?? true,
        sound_enabled: data.sound_enabled ?? true,
        per_type: data.per_type || {},
      })
    } catch (err) { console.error("[NotificationSettings] Failed to load preferences:", err); }
  }, [])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      await Promise.resolve()
      if (cancelled) return
      await fetchPrefs()
    })()
    return () => { cancelled = true }
  }, [fetchPrefs])

  // Save draft on changes
  useEffect(() => {
    saveDraft(prefs)
  }, [prefs, saveDraft])

  const updatePref = async (key: string, value: boolean) => {
    const newPerType = { ...prefs.per_type, [key]: value }
    setPrefs(prev => ({ ...prev, per_type: newPerType }))
    try {
      await api.patch("/notifications/preferences", { per_type: newPerType })
      toast.success("Preference saved")
    } catch {
      toast.error("Failed to save preference")
      setPrefs(prev => ({ ...prev, per_type: { ...prev.per_type, [key]: !value } }))
    }
  }

  const groups = NOTIFICATION_TYPES.reduce<Record<string, typeof NOTIFICATION_TYPES>>((acc, item) => {
    if (!acc[item.group]) acc[item.group] = []
    acc[item.group].push(item)
    return acc
  }, {})

  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div><Label>Push notifications</Label><p className="text-xs text-muted-foreground">Browser push notifications</p></div>
          <Switch checked={prefs.push_enabled} onCheckedChange={(v) => setPrefs(p => ({ ...p, push_enabled: v }))} />
        </div>
        <div className="flex items-center justify-between">
          <div><Label>Email notifications</Label><p className="text-xs text-muted-foreground">Email digest</p></div>
          <Switch checked={prefs.email_enabled} onCheckedChange={(v) => setPrefs(p => ({ ...p, email_enabled: v }))} />
        </div>
        <div className="flex items-center justify-between">
          <div><Label>Sound</Label><p className="text-xs text-muted-foreground">Notification sounds</p></div>
          <Switch checked={prefs.sound_enabled} onCheckedChange={(v) => setPrefs(p => ({ ...p, sound_enabled: v }))} />
        </div>
      </div>

      {Object.entries(groups).map(([group, items]) => (
        <div key={group} className="border-t border-border pt-4">
          <h3 className="text-sm font-semibold text-foreground mb-3">{group}</h3>
          <div className="space-y-3">
            {items.map((item) => (
              <div key={item.key} className="flex items-center justify-between">
                <Label className="text-sm font-normal">{item.label}</Label>
                <Switch
                  checked={prefs.per_type[item.key] ?? true}
                  onCheckedChange={(v) => updatePref(item.key, v)}
                />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
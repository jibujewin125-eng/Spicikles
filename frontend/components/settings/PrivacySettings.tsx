"use client"

import { useEffect, useState } from "react"
import { api } from "@/lib/api"
import { Switch } from "@/components/ui/switch"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import { toast } from "sonner"
import { Card } from "@/components/ui/card"

type ContactPerm = "relevant" | "interact" | "nobody"

interface PrivacyData {
  profile_discoverable: boolean
  show_approximate_location: boolean
  contact_permissions: ContactPerm
}

export default function PrivacySettings() {
  const [data, setData] = useState<PrivacyData>({
    profile_discoverable: true,
    show_approximate_location: true,
    contact_permissions: "relevant",
  })
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    api.get<PrivacyData>("/settings/privacy").then((d) => setData((p) => ({ ...p, ...d }))).catch((err) => { console.error("[PrivacySettings] Failed to load privacy settings:", err); toast.error("Failed to load privacy settings"); })
  }, [])

  const handleSave = async () => {
    setSaving(true)
    try {
      await api.patch("/settings/privacy", data)
      toast.success("Privacy settings saved")
    } catch {
      toast.error("Failed to save privacy settings")
    } finally {
      setSaving(false)
    }
  }

  const options: { value: ContactPerm; label: string; desc: string }[] = [
    { value: "relevant", label: "Relevant contacts only", desc: "Traders/farmers you interact with" },
    { value: "interact", label: "All interactions", desc: "Anyone you've messaged or bid with" },
    { value: "nobody", label: "Nobody", desc: "Hide your contact info completely" },
  ]

  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <Label>Profile discoverable</Label>
            <p className="text-xs text-muted-foreground">Allow others to find your profile</p>
          </div>
          <Switch checked={data.profile_discoverable} onCheckedChange={(v) => setData((p) => ({ ...p, profile_discoverable: v }))} />
        </div>
        <div className="flex items-center justify-between">
          <div>
            <Label>Show approximate location</Label>
            <p className="text-xs text-muted-foreground">Display your general area instead of exact location</p>
          </div>
          <Switch checked={data.show_approximate_location} onCheckedChange={(v) => setData((p) => ({ ...p, show_approximate_location: v }))} />
        </div>
      </div>

      <div className="space-y-3">
        <Label>Contact permissions</Label>
        {options.map((opt) => (
          <Card
            key={opt.value}
            className={`transition-colors ${
              data.contact_permissions === opt.value
                ? "border-primary bg-primary/5"
                : "border-border hover:bg-muted/50"
            }`}
          >
            <label className="flex items-start gap-3 p-3 cursor-pointer">
              <input
                type="radio"
                name="contact_permissions"
                value={opt.value}
                checked={data.contact_permissions === opt.value}
                onChange={() => setData((p) => ({ ...p, contact_permissions: opt.value }))}
                className="mt-0.5 accent-primary"
              />
              <div>
                <p className="text-sm font-medium text-foreground">{opt.label}</p>
                <p className="text-xs text-muted-foreground">{opt.desc}</p>
              </div>
            </label>
          </Card>
        ))}
      </div>

      <Button onClick={handleSave} disabled={saving} className="w-full sm:w-auto">
        {saving ? "Saving..." : "Save Settings"}
      </Button>
    </div>
  )
}

"use client"

import { useEffect, useState } from "react"
import { useAuth } from "@/lib/auth"
import { api } from "@/lib/api"
import { Select, SelectTrigger, SelectContent, SelectItem, SelectValue } from "@/components/ui/select"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { toast } from "sonner"
import { useSettingsDraft } from "./useSettingsDraft"

const COMMODITIES = ["cardamom", "black_pepper", "turmeric", "nutmeg"] as const
const UNITS = ["kg", "quintal"] as const
const PAYMENT_METHODS = ["cash", "upi", "bank_transfer"] as const
const DELIVERY_METHODS = ["pickup", "delivery", "both"] as const
const QUALITY_GRADES = ["premium", "standard", "economy"] as const

interface TradingPrefs {
  preferred_commodities: string[]
  preferred_unit: string
  preferred_payment_method: string
  preferred_delivery_method: string
  preferred_buying_area: string
  preferred_quantity_range: string
  preferred_quality_grade: string
}

const INITIAL_DATA: TradingPrefs = {
  preferred_commodities: [],
  preferred_unit: "kg",
  preferred_payment_method: "cash",
  preferred_delivery_method: "pickup",
  preferred_buying_area: "",
  preferred_quantity_range: "",
  preferred_quality_grade: "standard",
}

export default function TradingPreferences() {
  const { role } = useAuth()
  const isTrader = role === "trader"
  const [prefs, setPrefs] = useState<TradingPrefs>(INITIAL_DATA)
  const [saving, setSaving] = useState(false)

  const { saveDraft, clearDraft } = useSettingsDraft<TradingPrefs>({
    sectionKey: "trading",
    initialData: INITIAL_DATA,
    onDataChange: (data) => setPrefs(data),
  })

  useEffect(() => {
    api.get<TradingPrefs>("/settings/user")
      .then((d) => setPrefs((p) => ({ ...p, ...d })))
      .catch((err) => { console.error("[TradingPreferences] Failed to load preferences:", err); toast.error("Failed to load trading preferences"); })
  }, [])

  // Save draft on changes
  useEffect(() => {
    saveDraft(prefs)
  }, [prefs, saveDraft])

  const toggleCommodity = (c: string) => {
    setPrefs((p) => ({
      ...p,
      preferred_commodities: p.preferred_commodities.includes(c)
        ? p.preferred_commodities.filter((x) => x !== c)
        : [...p.preferred_commodities, c],
    }))
  }

  const handleSave = async () => {
    setSaving(true)
    try {
      await api.patch("/settings/user", prefs)
      clearDraft()
      toast.success("Trading preferences saved")
    } catch {
      toast.error("Failed to save preferences")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <Label>Preferred Commodities</Label>
        <div className="flex flex-wrap gap-2">
          {COMMODITIES.map((c) => (
            <button
              key={c}
              onClick={() => toggleCommodity(c)}
              className={`px-3 py-1.5 rounded-md border text-sm capitalize transition-colors ${
                prefs.preferred_commodities.includes(c)
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-background text-foreground border-border hover:bg-muted"
              }`}
            >
              {c.replace("_", " ")}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label>Preferred Unit</Label>
          <Select value={prefs.preferred_unit} onValueChange={(v) => setPrefs((p) => ({ ...p, preferred_unit: v }))}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>{UNITS.map((u) => <SelectItem key={u} value={u}>{u === "kg" ? "Kilograms" : "Quintal"}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label>Payment Method</Label>
          <Select value={prefs.preferred_payment_method} onValueChange={(v) => setPrefs((p) => ({ ...p, preferred_payment_method: v }))}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>{PAYMENT_METHODS.map((m) => <SelectItem key={m} value={m}>{m.replace("_", " ")}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label>Delivery Method</Label>
          <Select value={prefs.preferred_delivery_method} onValueChange={(v) => setPrefs((p) => ({ ...p, preferred_delivery_method: v }))}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>{DELIVERY_METHODS.map((d) => <SelectItem key={d} value={d}>{d}</SelectItem>)}</SelectContent>
          </Select>
        </div>
      </div>

      {isTrader && (
        <div className="space-y-4 pt-2 border-t border-border">
          <h4 className="text-sm font-semibold text-foreground">Trader Extras</h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Buying Area</Label>
              <Input value={prefs.preferred_buying_area} onChange={(e) => setPrefs((p) => ({ ...p, preferred_buying_area: e.target.value }))} placeholder="e.g. Idukki" />
            </div>
            <div className="space-y-2">
              <Label>Quantity Range</Label>
              <Input value={prefs.preferred_quantity_range} onChange={(e) => setPrefs((p) => ({ ...p, preferred_quantity_range: e.target.value }))} placeholder="e.g. 100-500 kg" />
            </div>
            <div className="space-y-2">
              <Label>Quality Grade</Label>
              <Select value={prefs.preferred_quality_grade} onValueChange={(v) => setPrefs((p) => ({ ...p, preferred_quality_grade: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{QUALITY_GRADES.map((g) => <SelectItem key={g} value={g}>{g}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
        </div>
      )}

      <Button onClick={handleSave} disabled={saving} className="w-full sm:w-auto">
        {saving ? "Saving..." : "Save Preferences"}
      </Button>
    </div>
  )
}
"use client"

import { useEffect, useState, useCallback } from "react"
import { api } from "@/lib/api"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import { toast } from "sonner"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { AlertTriangle, Clock } from "lucide-react"
import { useSettingsDraft } from "./useSettingsDraft"

function getPasswordStrength(pw: string): { label: string; value: number; color: string } {
  let score = 0
  if (pw.length >= 8) score++
  if (pw.length >= 10) score++
  if (pw.length >= 12) score++
  if (/[A-Z]/.test(pw)) score++
  if (/[0-9]/.test(pw)) score++
  if (/[^A-Za-z0-9]/.test(pw)) score++

  if (score <= 2) return { label: "Weak", value: 25, color: "bg-red-500" }
  if (score <= 3) return { label: "Fair", value: 50, color: "bg-orange-500" }
  if (score <= 4) return { label: "Good", value: 75, color: "bg-yellow-500" }
  return { label: "Strong", value: 100, color: "bg-green-500" }
}

interface PasswordFormData {
  currentPassword: string
  newPassword: string
  confirmPassword: string
}

const INITIAL_DATA: PasswordFormData = { currentPassword: "", newPassword: "", confirmPassword: "" }

export default function PasswordSettings() {
  const [currentPassword, setCurrentPassword] = useState("")
  const [newPassword, setNewPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [cooldownRemaining, setCooldownRemaining] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)

  const { saveDraft, clearDraft } = useSettingsDraft<PasswordFormData>({
    sectionKey: "password",
    initialData: INITIAL_DATA,
    onDataChange: (data) => {
      setCurrentPassword(data.currentPassword)
      setNewPassword(data.newPassword)
      setConfirmPassword(data.confirmPassword)
    },
  })

  const fetchStatus = useCallback(async () => {
    try {
      const data = await api.get<any>("/auth/security-status")
      setCooldownRemaining(data.password_cooldown_remaining)
    } catch (err) { console.error("[PasswordSettings] Failed to fetch security status:", err); }
  }, [])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      await Promise.resolve()
      if (cancelled) return
      await fetchStatus()
    })()
    return () => { cancelled = true }
  }, [fetchStatus])

  // Save draft on changes
  useEffect(() => {
    saveDraft({ currentPassword, newPassword, confirmPassword })
  }, [currentPassword, newPassword, confirmPassword, saveDraft])

  const strength = getPasswordStrength(newPassword)
  const passwordsMatch = newPassword === confirmPassword
  const isCoolingDown = cooldownRemaining !== null && cooldownRemaining > 0

  const formatRemaining = (seconds: number) => {
    const h = Math.floor(seconds / 3600)
    const m = Math.floor((seconds % 3600) / 60)
    return `${h}h ${m}m`
  }

  const handleChange = async () => {
    if (isCoolingDown) {
      toast.error(`Cool-off active. Try again in ${formatRemaining(cooldownRemaining!)}`)
      return
    }
    if (!currentPassword || !newPassword) {
      toast.error("Please fill in all fields")
      return
    }
    if (!passwordsMatch) {
      toast.error("New passwords do not match")
      return
    }
    if (newPassword.length < 8) {
      toast.error("Password must be at least 8 characters")
      return
    }

    setSaving(true)
    try {
      await api.post("/auth/change-password", {
        current_password: currentPassword,
        new_password: newPassword,
        confirm_password: confirmPassword,
      })
      toast.success("Password changed successfully")
      setCurrentPassword("")
      setNewPassword("")
      setConfirmPassword("")
      clearDraft()
      fetchStatus()
    } catch (err: any) {
      const msg = err.message || "Failed to change password"
      if (msg.includes("cool-off")) {
        fetchStatus()
      }
      toast.error(msg)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6">
      {isCoolingDown && (
        <Alert className="border-amber-500/50 bg-amber-500/10">
          <AlertTriangle className="h-4 w-4 text-amber-500" />
          <AlertDescription className="text-amber-600 dark:text-amber-400">
            <Clock className="inline h-3 w-3 mr-1" />
            Password change cool-off active. Try again in <strong>{formatRemaining(cooldownRemaining!)}</strong>.
          </AlertDescription>
        </Alert>
      )}

      <div className="space-y-5">
        <div className="space-y-2">
          <Label htmlFor="current-pw">Current Password</Label>
          <Input id="current-pw" type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} placeholder="Enter current password" />
        </div>

        <div className="space-y-2">
          <Label htmlFor="new-pw">New Password</Label>
          <Input id="new-pw" type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="Enter new password" disabled={isCoolingDown} />
          {newPassword.length > 0 && (
            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">Strength</span>
                <span className="font-medium">{strength.label}</span>
              </div>
              <div className="relative h-2 w-full overflow-hidden rounded-full bg-secondary">
                <div className={`h-full transition-all ${strength.color}`} style={{ width: `${strength.value}%` }} />
              </div>
            </div>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="confirm-pw">Confirm New Password</Label>
          <Input id="confirm-pw" type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="Confirm new password" disabled={isCoolingDown} />
          {confirmPassword.length > 0 && !passwordsMatch && (
            <p className="text-xs text-red-500">Passwords do not match</p>
          )}
        </div>
      </div>

      <Button onClick={handleChange} disabled={saving || isCoolingDown} className="w-full sm:w-auto">
        {saving ? "Changing..." : "Change Password"}
      </Button>
    </div>
  )
}
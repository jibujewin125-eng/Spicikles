"use client"

import { useEffect, useState, useCallback } from "react"
import { api } from "@/lib/api"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog"
import { toast } from "sonner"
import { ShieldCheck, ShieldOff, Monitor, Smartphone, Globe, Trash2, LogOut } from "lucide-react"

interface SecurityStatus {
  two_factor_enabled: boolean
  active_sessions_count: number
  last_password_change: string
}

interface Session {
  id: string
  device_info: string
  ip_address: string
  created_at: string
  last_active: string
  is_current: boolean
}

interface SetupData {
  secret: string
  qr_uri: string
  backup_codes: string[]
}

export default function SecuritySettings() {
  const [status, setStatus] = useState<SecurityStatus | null>(null)
  const [sessions, setSessions] = useState<Session[]>([])
  const [setupOpen, setSetupOpen] = useState(false)
  const [setupData, setSetupData] = useState<SetupData | null>(null)
  const [verifyCode, setVerifyCode] = useState("")
  const [disableCode, setDisableCode] = useState("")
  const [loading, setLoading] = useState(true)
  const [verifying, setVerifying] = useState(false)

  const fetchStatus = useCallback(async () => {
    try {
      const [s, sess] = await Promise.all([
        api.get<SecurityStatus>("/auth/security-status"),
        api.get<Session[]>("/settings/sessions"),
      ])
      setStatus(s)
      setSessions(sess)
    } catch (err: any) {
      toast.error(err.message || "Failed to load security status")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { fetchStatus() }, [fetchStatus])

  const handleEnable2FA = async () => {
    try {
      const data = await api.post<SetupData>("/settings/2fa/setup")
      setSetupData(data)
      setSetupOpen(true)
    } catch (err: any) {
      toast.error(err.message || "Failed to initiate 2FA setup")
    }
  }

  const handleVerify2FA = async () => {
    if (verifyCode.length !== 6) { toast.error("Enter a 6-digit code"); return }
    setVerifying(true)
    try {
      await api.post("/settings/2fa/verify", { code: verifyCode })
      toast.success("Two-factor authentication enabled")
      setSetupOpen(false)
      setVerifyCode("")
      setSetupData(null)
      fetchStatus()
    } catch (err: any) {
      toast.error(err.message || "Invalid code")
    } finally {
      setVerifying(false)
    }
  }

  const handleDisable2FA = async () => {
    if (disableCode.length !== 6) { toast.error("Enter a 6-digit code"); return }
    try {
      await api.post("/settings/2fa/disable", { code: disableCode })
      toast.success("Two-factor authentication disabled")
      setDisableCode("")
      fetchStatus()
    } catch (err: any) {
      toast.error(err.message || "Invalid code")
    }
  }

  const handleRevokeSession = async (id: string) => {
    try {
      await api.delete(`/settings/sessions/${id}`)
      toast.success("Session revoked")
      fetchStatus()
    } catch (err: any) {
      toast.error(err.message || "Failed to revoke session")
    }
  }

  const handleRevokeAll = async () => {
    try {
      await api.post("/settings/sessions/revoke-all")
      toast.success("All other sessions revoked")
      fetchStatus()
    } catch (err: any) {
      toast.error(err.message || "Failed to revoke sessions")
    }
  }

  const sessionIcon = (info: string) => {
    if (/mobile|android|iphone/i.test(info)) return <Smartphone className="h-4 w-4 text-muted-foreground" />
    if (/chrome|firefox|safari|edge/i.test(info)) return <Globe className="h-4 w-4 text-muted-foreground" />
    return <Monitor className="h-4 w-4 text-muted-foreground" />
  }

  if (loading) return <div className="p-6 text-sm text-muted-foreground">Loading security settings...</div>

  const inputClass = "w-full px-3 py-2 bg-muted/30 border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary/30 focus:outline-none text-foreground"

  return (
    <div className="space-y-6">
      {/* 2FA Section */}
      <div className="border border-border rounded-lg p-4 bg-card space-y-4">
        <div className="flex items-center justify-between">
          <div className="space-y-1">
            <Label className="text-sm font-semibold">Two-Factor Authentication</Label>
            <p className="text-xs text-muted-foreground">
              {status?.two_factor_enabled ? "Enabled — your account is protected" : "Add an extra layer of security"}
            </p>
          </div>
          <Switch
            checked={status?.two_factor_enabled}
            onCheckedChange={(v) => (v ? handleEnable2FA() : setDisableCode(""))}
            disabled={verifying}
          />
        </div>

        {status?.two_factor_enabled ? (
          <div className="flex items-end gap-2">
            <div className="flex-1 space-y-1">
              <Label htmlFor="disable-code" className="text-xs">Enter 6-digit code to disable</Label>
              <Input id="disable-code" placeholder="000000" maxLength={6} value={disableCode} onChange={(e) => setDisableCode(e.target.value.replace(/\D/g, ""))} />
            </div>
            <Button variant="destructive" size="sm" onClick={handleDisable2FA} disabled={disableCode.length !== 6}>
              <ShieldOff className="h-4 w-4" /> Disable
            </Button>
          </div>
        ) : null}
      </div>

      {/* Sessions Section */}
      <div className="border border-border rounded-lg p-4 bg-card space-y-4">
        <div className="flex items-center justify-between">
          <div className="space-y-1">
            <Label className="text-sm font-semibold">Active Sessions</Label>
            <p className="text-xs text-muted-foreground">{status?.active_sessions_count} session(s) currently active</p>
          </div>
          <Button variant="outline" size="sm" onClick={handleRevokeAll}>
            <Trash2 className="h-4 w-4" /> Revoke All
          </Button>
        </div>

        <div className="space-y-2">
          {sessions.map((s) => (
            <div key={s.id} className="flex items-center justify-between p-3 rounded-lg border border-border bg-muted/20">
              <div className="flex items-center gap-3">
                {sessionIcon(s.device_info)}
                <div>
                  <p className="text-sm font-medium">{s.device_info}</p>
                  <p className="text-xs text-muted-foreground">{s.ip_address} · {new Date(s.last_active).toLocaleDateString()}</p>
                </div>
              </div>
              {s.is_current ? (
                <span className="text-xs text-primary font-medium px-2 py-1 rounded bg-primary/10">Current</span>
              ) : (
                <Button variant="ghost" size="sm" onClick={() => handleRevokeSession(s.id)}>
                  <LogOut className="h-4 w-4" />
                </Button>
              )}
            </div>
          ))}
          {sessions.length === 0 && <p className="text-xs text-muted-foreground text-center py-2">No active sessions</p>}
        </div>
      </div>

      {/* 2FA Setup Dialog */}
      <Dialog open={setupOpen} onOpenChange={setSetupOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Set Up Two-Factor Authentication</DialogTitle>
          </DialogHeader>

          {setupData && (
            <div className="space-y-4">
              <div className="space-y-2">
                <p className="text-xs text-muted-foreground">Scan this QR code with your authenticator app:</p>
                <div className="bg-white p-3 rounded-lg inline-block">
                  <img src={setupData.qr_uri} alt="2FA QR Code" className="w-40 h-40" />
                </div>
              </div>

              <div className="space-y-1">
                <p className="text-xs text-muted-foreground">Or enter this secret manually:</p>
                <code className="block text-sm font-mono bg-muted/50 p-2 rounded border border-border break-all">{setupData.secret}</code>
              </div>

              <div className="space-y-1">
                <p className="text-xs text-muted-foreground">Backup codes (save these somewhere safe):</p>
                <div className="grid grid-cols-2 gap-1">
                  {setupData.backup_codes.map((c, i) => (
                    <code key={i} className="text-xs font-mono bg-muted/50 p-1.5 rounded border border-border text-center">{c}</code>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="verify-code" className="text-sm">Enter 6-digit verification code</Label>
                <Input id="verify-code" placeholder="000000" maxLength={6} value={verifyCode} onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g, ""))} />
              </div>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => { setSetupOpen(false); setVerifyCode(""); setSetupData(null) }}>Cancel</Button>
            <Button onClick={handleVerify2FA} disabled={verifying || verifyCode.length !== 6}>
              <ShieldCheck className="h-4 w-4" /> {verifying ? "Verifying..." : "Enable 2FA"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

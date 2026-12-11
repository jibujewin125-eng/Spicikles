"use client"

import { useEffect, useState, useCallback, useRef } from "react"
import Image from "next/image"
import QRCode from "qrcode"
import { api } from "@/lib/api"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog"
import { toast } from "sonner"
import { ShieldCheck, ShieldOff, Monitor, Smartphone, Globe, Trash2, LogOut, KeyRound, Mail } from "lucide-react"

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

type SetupStep = "info" | "verify" | "forgot" | "recovery"

export default function SecuritySettings() {
  const [status, setStatus] = useState<SecurityStatus | null>(null)
  const [sessions, setSessions] = useState<Session[]>([])
  const [setupOpen, setSetupOpen] = useState(false)
  const [setupData, setSetupData] = useState<SetupData | null>(null)
  const [setupStep, setSetupStep] = useState<SetupStep>("info")
  const [verifyCode, setVerifyCode] = useState("")
  const [backupCode, setBackupCode] = useState("")
  const [recoveryEmail, setRecoveryEmail] = useState("")
  const [disableCode, setDisableCode] = useState("")
  const [loading, setLoading] = useState(true)
  const [verifying, setVerifying] = useState(false)
  const [qrDataUrl, setQrDataUrl] = useState<string>("")

  // Refs for focus management
  const verifyCodeInputRef = useRef<HTMLInputElement>(null)
  const backupCodeInputRef = useRef<HTMLInputElement>(null)
  const recoveryEmailInputRef = useRef<HTMLInputElement>(null)
  const disableCodeInputRef = useRef<HTMLInputElement>(null)
  const previousActiveElementRef = useRef<HTMLElement | null>(null)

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

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      await Promise.resolve()
      if (cancelled) return
      await fetchStatus()
    })()
    return () => { cancelled = true }
  }, [fetchStatus])

  useEffect(() => {
    if (setupData?.qr_uri) {
      QRCode.toDataURL(setupData.qr_uri, {
        width: 160,
        margin: 2,
        color: { dark: "#000000", light: "#ffffff" },
      }).then(setQrDataUrl).catch(console.error)
    }
  }, [setupData])

  // Focus management for dialog
  useEffect(() => {
    if (setupOpen) {
      previousActiveElementRef.current = document.activeElement as HTMLElement
      // Focus first input based on step
      setTimeout(() => {
        if (setupStep === "verify") verifyCodeInputRef.current?.focus()
        else if (setupStep === "forgot") backupCodeInputRef.current?.focus()
        else if (setupStep === "recovery") recoveryEmailInputRef.current?.focus()
      }, 100)
    } else if (previousActiveElementRef.current) {
      previousActiveElementRef.current.focus()
      previousActiveElementRef.current = null
    }
  }, [setupOpen, setupStep])

  const resetSetupDialog = () => {
    setSetupOpen(false)
    setSetupStep("info")
    setVerifyCode("")
    setBackupCode("")
    setRecoveryEmail("")
    setSetupData(null)
    setQrDataUrl("")
  }

  const handleEnable2FA = async () => {
    try {
      const data = await api.post<SetupData>("/settings/2fa/setup")
      setSetupData(data)
      setSetupOpen(true)
      setSetupStep("verify")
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
      resetSetupDialog()
      fetchStatus()
    } catch (err: any) {
      toast.error(err.message || "Invalid code")
    } finally {
      setVerifying(false)
    }
  }

  const handleVerifyBackupCode = async () => {
    if (backupCode.length !== 8) { toast.error("Enter your 8-character backup code"); return }
    setVerifying(true)
    try {
      await api.post("/settings/2fa/verify", { code: backupCode })
      toast.success("Two-factor authentication enabled")
      resetSetupDialog()
      fetchStatus()
    } catch (err: any) {
      toast.error(err.message || "Invalid backup code")
    } finally {
      setVerifying(false)
    }
  }

  const handleRequestRecovery = async () => {
    if (!recoveryEmail) { toast.error("Enter your email address"); return }
    setVerifying(true)
    try {
      await api.post("/auth/2fa/recovery-request", { email: recoveryEmail })
      toast.success("If an account with that email exists, a recovery request has been sent to admin.")
      resetSetupDialog()
    } catch (err: any) {
      toast.error(err.message || "Failed to send recovery request")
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

  return (
    <div className="space-y-6">
      {/* 2FA Section */}
      <div className="border border-border rounded-xl p-4 bg-card space-y-4">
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
              <Input
                ref={disableCodeInputRef}
                id="disable-code"
                placeholder="000000"
                maxLength={6}
                value={disableCode}
                onChange={(e) => setDisableCode(e.target.value.replace(/\D/g, ""))}
              />
            </div>
            <Button variant="destructive" size="sm" onClick={handleDisable2FA} disabled={disableCode.length !== 6}>
              <ShieldOff className="h-4 w-4" /> Disable
            </Button>
          </div>
        ) : null}
      </div>

      {/* Sessions Section */}
      <div className="border border-border rounded-xl p-4 bg-card space-y-4">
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
            <div key={s.id} className="flex items-center justify-between gap-2 p-3 rounded-xl border border-border bg-muted/20">
              <div className="flex items-center gap-3 min-w-0">
                {sessionIcon(s.device_info)}
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate">{s.device_info}</p>
                  <p className="text-xs text-muted-foreground truncate">{s.ip_address} · {new Date(s.last_active).toLocaleDateString()}</p>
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
        <DialogContent className="flex max-h-[calc(100dvh-2rem)] w-full max-w-md flex-col gap-0 overflow-hidden p-0">
          <DialogHeader className="shrink-0 border-b border-border px-6 py-4 pr-12 text-left">
            <DialogTitle>Set Up Two-Factor Authentication</DialogTitle>
          </DialogHeader>

          {/* Body scrolls; header and footer stay visible so the actions are never clipped. */}
          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
            {setupStep === "verify" && setupData && (
              <div className="space-y-4">
                <div className="bg-primary/5 border border-primary/20 rounded-lg p-3 space-y-2">
                  <p className="text-sm font-medium text-foreground">How it works</p>
                  <ul className="text-xs text-muted-foreground space-y-1 list-disc list-inside">
                    <li>After enabling, you&apos;ll need to enter a 6-digit code from your authenticator app each time you log in.</li>
                    <li>You&apos;ll receive <strong>2 backup codes</strong>. Save them somewhere safe — you can use each one once if you lose access to your authenticator.</li>
                    <li>If you lose both your authenticator and backup codes, you&apos;ll need to request account recovery from admin, which may take up to 24 hours.</li>
                  </ul>
                </div>

                <div className="space-y-2">
                  <p className="text-xs text-muted-foreground">Scan this QR code with your authenticator app:</p>
                  <div className="bg-white p-3 rounded-lg inline-block">
                    {qrDataUrl ? (
                      /* Client-generated QR data: URL — next/image serves data: srcs as-is. */
                      <Image src={qrDataUrl} alt="2FA QR Code" width={160} height={160} unoptimized className="w-40 h-40" />
                    ) : (
                      <div className="w-40 h-40 bg-muted animate-pulse rounded" />
                    )}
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
                  <Input
                    ref={verifyCodeInputRef}
                    id="verify-code"
                    placeholder="000000"
                    maxLength={6}
                    value={verifyCode}
                    onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g, ""))}
                    autoComplete="one-time-code"
                  />
                </div>
              </div>
            )}

            {setupStep === "forgot" && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <p className="text-sm text-muted-foreground">Enter one of your 8-character backup codes. Each backup code can only be used once.</p>
                  <div className="space-y-2">
                    <Label htmlFor="backup-code" className="text-sm">Backup code</Label>
                    <Input
                      ref={backupCodeInputRef}
                      id="backup-code"
                      placeholder="A1B2C3D4"
                      maxLength={8}
                      className="font-mono"
                      value={backupCode}
                      onChange={(e) => setBackupCode(e.target.value.toUpperCase().replace(/[^A-F0-9]/g, ""))}
                    />
                  </div>
                </div>
              </div>
            )}

            {setupStep === "recovery" && (
              <div className="space-y-4">
                <div className="bg-muted/50 border border-border rounded-lg p-3 space-y-2">
                  <p className="text-sm font-medium text-foreground">Account Recovery</p>
                  <p className="text-xs text-muted-foreground">
                    If you&apos;ve lost access to both your authenticator app and backup codes, we can send a recovery request to our admin team.
                    They will review your request and send you a 6-digit recovery code within 24 hours.
                  </p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="recovery-email" className="text-sm">Your email address</Label>
                  <Input
                    ref={recoveryEmailInputRef}
                    id="recovery-email"
                    type="email"
                    placeholder="you@example.com"
                    value={recoveryEmail}
                    onChange={(e) => setRecoveryEmail(e.target.value)}
                    autoComplete="email"
                  />
                </div>
              </div>
            )}
          </div>

          <DialogFooter className="shrink-0 flex-col gap-2 border-t border-border px-6 py-4 sm:flex-col sm:justify-end sm:space-x-0">
            {setupStep === "verify" && (
              <div className="flex w-full flex-wrap items-center justify-between gap-2">
                <Button variant="ghost" size="sm" onClick={() => setSetupStep("forgot")}>
                  <KeyRound className="h-4 w-4" /> Forgot code?
                </Button>
                <div className="flex gap-2">
                  <Button variant="outline" onClick={resetSetupDialog}>Cancel</Button>
                  <Button onClick={handleVerify2FA} disabled={verifying || verifyCode.length !== 6}>
                    <ShieldCheck className="h-4 w-4" /> {verifying ? "Verifying..." : "Enable 2FA"}
                  </Button>
                </div>
              </div>
            )}

            {setupStep === "forgot" && (
              <>
                <div className="flex w-full flex-wrap items-center justify-between gap-2">
                  <Button variant="ghost" size="sm" onClick={() => { setSetupStep("verify"); setBackupCode("") }}>
                    Back
                  </Button>
                  <div className="flex gap-2">
                    <Button variant="outline" onClick={resetSetupDialog}>Cancel</Button>
                    <Button onClick={handleVerifyBackupCode} disabled={verifying || backupCode.length !== 8}>
                      <ShieldCheck className="h-4 w-4" /> {verifying ? "Verifying..." : "Use Backup Code"}
                    </Button>
                  </div>
                </div>
                {/* Always its own full-width row — previously `w-full mt-2` inside a
                    sm:flex-row footer, which overflowed horizontally on desktop. */}
                <Button variant="ghost" size="sm" className="w-full" onClick={() => { setSetupStep("recovery"); setBackupCode("") }}>
                  No backup codes? Request account recovery
                </Button>
              </>
            )}

            {setupStep === "recovery" && (
              <div className="flex w-full flex-wrap items-center justify-between gap-2">
                <Button variant="ghost" size="sm" onClick={() => { setSetupStep("forgot"); setRecoveryEmail("") }}>
                  Back
                </Button>
                <div className="flex gap-2">
                  <Button variant="outline" onClick={resetSetupDialog}>Cancel</Button>
                  <Button onClick={handleRequestRecovery} disabled={verifying || !recoveryEmail}>
                    <Mail className="h-4 w-4" /> {verifying ? "Sending..." : "Send Recovery Request"}
                  </Button>
                </div>
              </div>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
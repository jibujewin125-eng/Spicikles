"use client"

import { useState } from "react"
import { api } from "@/lib/api"
import { Dialog, DialogTrigger, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import { toast } from "sonner"

export default function DangerZone() {
  const [deactivateOpen, setDeactivateOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deactivatePw, setDeactivatePw] = useState("")
  const [deletePw, setDeletePw] = useState("")
  const [deleteConfirm, setDeleteConfirm] = useState("")
  const [loading, setLoading] = useState(false)

  const handleDeactivate = async () => {
    setLoading(true)
    try {
      await api.post("/settings/account/deactivate", { password: deactivatePw })
      toast.success("Account deactivated")
      setDeactivateOpen(false)
      setDeactivatePw("")
    } catch (err: any) {
      toast.error(err.message || "Failed to deactivate account")
    } finally {
      setLoading(false)
    }
  }

  const handleDelete = async () => {
    if (deleteConfirm !== "DELETE") {
      toast.error("Type DELETE to confirm")
      return
    }
    setLoading(true)
    try {
      await api.post("/settings/account/delete", { password: deletePw, confirmation: "DELETE" })
      toast.success("Account deleted")
      // Deliberate hard navigation: deletion must purge every piece of
      // in-memory client state (auth context, sockets), which a client-side
      // transition would keep alive until the next reload.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.href = "/"
    } catch (err: any) {
      toast.error(err.message || "Failed to delete account")
    } finally {
      setLoading(false)
    }
  }

  const sectionClass = "rounded-lg border-2 border-destructive/40 p-4 space-y-3"
  const inputClass = "bg-background border-border"

  return (
    <div className="space-y-6">
      <div className={sectionClass}>
        <div>
          <h4 className="text-sm font-semibold text-foreground">Deactivate Account</h4>
          <p className="text-xs text-muted-foreground">Your profile will be hidden but data is retained.</p>
        </div>
        <Dialog open={deactivateOpen} onOpenChange={setDeactivateOpen}>
          <DialogTrigger asChild>
            <Button variant="outline" className="border-destructive/50 text-destructive hover:bg-destructive/10">Deactivate Account</Button>
          </DialogTrigger>
          <DialogContent className="border-border">
            <DialogHeader>
              <DialogTitle>Deactivate Account</DialogTitle>
              <DialogDescription>Enter your password to deactivate.</DialogDescription>
            </DialogHeader>
            <div className="space-y-2">
              <Label>Password</Label>
              <Input type="password" value={deactivatePw} onChange={(e) => setDeactivatePw(e.target.value)} className={inputClass} placeholder="Your password" />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDeactivateOpen(false)}>Cancel</Button>
              <Button variant="destructive" disabled={!deactivatePw || loading} onClick={handleDeactivate}>
                {loading ? "Deactivating..." : "Deactivate"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      <div className={sectionClass}>
        <div>
          <h4 className="text-sm font-semibold text-foreground">Delete Account</h4>
          <p className="text-xs text-muted-foreground">Permanently delete your account and all data. This cannot be undone.</p>
        </div>
        <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
          <DialogTrigger asChild>
            <Button variant="destructive">Delete Account</Button>
          </DialogTrigger>
          <DialogContent className="border-border">
            <DialogHeader>
              <DialogTitle>Delete Account</DialogTitle>
              <DialogDescription>This is irreversible. Enter your password and type DELETE to confirm.</DialogDescription>
            </DialogHeader>
            <div className="space-y-2">
              <Label>Password</Label>
              <Input type="password" value={deletePw} onChange={(e) => setDeletePw(e.target.value)} className={inputClass} placeholder="Your password" />
            </div>
            <div className="space-y-2">
              <Label>Type DELETE to confirm</Label>
              <Input value={deleteConfirm} onChange={(e) => setDeleteConfirm(e.target.value)} className={inputClass} placeholder="DELETE" />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDeleteOpen(false)}>Cancel</Button>
              <Button variant="destructive" disabled={!deletePw || deleteConfirm !== "DELETE" || loading} onClick={handleDelete}>
                {loading ? "Deleting..." : "Permanently Delete"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  )
}

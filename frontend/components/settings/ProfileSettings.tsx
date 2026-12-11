"use client"

import { useCallback, useEffect, useState } from "react"
import { useAuth } from "@/lib/auth"
import { api } from "@/lib/api"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { ImageUpload } from "@/components/ui/ImageUpload"
import { toast } from "sonner"
import { resolveUploadUrl } from "@/lib/backend-origin"
import { useSettingsDraft } from "./useSettingsDraft"

interface ProfileData {
  name: string
  email: string
  role: string
  avatar_url?: string | null
  created_at: string
}

interface ProfileFormData {
  name: string
  email: string
}

const INITIAL_DATA: ProfileFormData = { name: "", email: "" }

export default function ProfileSettings() {
  const { user, refreshUser } = useAuth()
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(true)

  const { saveDraft, clearDraft } = useSettingsDraft<ProfileFormData>({
    sectionKey: "profile",
    initialData: INITIAL_DATA,
    onDataChange: (data) => {
      setName(data.name)
      setEmail(data.email)
    },
  })

  useEffect(() => {
    const load = async () => {
      try {
        const data = await api.get<ProfileData>("/users/profile")
        setName(data.name || "")
        setEmail(data.email || "")
        setAvatarUrl(data.avatar_url || null)
      } catch {
        if (user) {
          setName(user.name || "")
          setEmail(user.email || "")
        }
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [user])

  // Save draft on changes
  useEffect(() => {
    saveDraft({ name, email })
  }, [name, email, saveDraft])

  /**
   * Remove a stored image once the profile no longer points at it.
   *
   * The order matters: the profile is updated FIRST, and only then is
   * the old file deleted. A failed save must never leave the account
   * pointing at a file that has already been removed.
   */
  const removeStoredImage = useCallback(async (url: string | null) => {
    if (!url) return
    try {
      await api.delete(
        `/upload/image?url=${encodeURIComponent(url)}&bucket=avatars`
      )
    } catch {
      // A file left behind in the bucket is not worth failing the change for.
    }
  }, [])

  /**
   * The photo is saved the moment it is uploaded.
   *
   * It used to be written to the profile only when "Save Changes" was
   * pressed, so an uploaded photo could be lost by navigating away - and
   * the toast said "Avatar updated" when nothing had been saved at all.
   */
  const handleImageUpload = useCallback(
    async (url: string) => {
      const previous = avatarUrl
      try {
        await api.patch("/users/profile", { avatar_url: url })
        setAvatarUrl(url)
        await refreshUser()
        await removeStoredImage(previous)
        toast.success("Avatar updated")
      } catch (err: any) {
        toast.error(err?.message || "Could not save the new photo")
      }
    },
    [avatarUrl, refreshUser, removeStoredImage]
  )

  const handleImageDelete = useCallback(async () => {
    const previous = avatarUrl
    try {
      await api.patch("/users/profile", { avatar_url: null })
      setAvatarUrl(null)
      await refreshUser()
      await removeStoredImage(previous)
      toast.success("Avatar removed")
    } catch (err: any) {
      toast.error(err?.message || "Could not remove the photo")
    }
  }, [avatarUrl, refreshUser, removeStoredImage])

  const handleSave = async () => {
    if (!name.trim()) {
      toast.error("Name is required")
      return
    }
    setSaving(true)
    try {
      await api.patch("/users/profile", { name: name.trim(), email: email.trim() })
      await refreshUser()
      clearDraft()
      toast.success("Profile updated")
    } catch (err: any) {
      toast.error(err.message || "Failed to update profile")
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-24 bg-muted rounded-xl w-full" />
        <div className="h-10 bg-muted rounded-lg w-3/4" />
        <div className="h-10 bg-muted rounded-lg w-1/2" />
        <div className="h-10 bg-muted rounded-lg w-2/3" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <ImageUpload
          currentImage={resolveUploadUrl(avatarUrl)}
          onUpload={handleImageUpload}
          onDelete={handleImageDelete}
        />
        <div className="min-w-0">
          <p className="font-semibold text-foreground truncate">{name || "Unnamed User"}</p>
          <Badge variant="secondary" className="mt-1 capitalize">{user?.role || "farmer"}</Badge>
        </div>
      </div>

      <div className="space-y-5">
        <div className="space-y-2">
          <Label htmlFor="name">Full Name</Label>
          <Input id="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" />
        </div>

        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="your@email.com" />
        </div>

        <div className="space-y-2">
          <Label>Member Since</Label>
          <p className="text-sm text-muted-foreground">
            {user?.created_at ? new Date(user.created_at).toLocaleDateString("en-IN", { year: "numeric", month: "long", day: "numeric" }) : "Unknown"}
          </p>
        </div>
      </div>

      <Button onClick={handleSave} disabled={saving} className="w-full sm:w-auto">
        {saving ? "Saving..." : "Save Changes"}
      </Button>
    </div>
  )
}
"use client"

import { useEffect, useState } from "react"
import { useAuth } from "@/lib/auth"
import { api } from "@/lib/api"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { ImageUpload } from "@/components/ui/ImageUpload"
import { toast } from "sonner"

interface ProfileData {
  name: string
  email: string
  role: string
  avatar_url?: string | null
  created_at: string
}

export default function ProfileSettings() {
  const { user, refreshUser } = useAuth()
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(true)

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

  const handleSave = async () => {
    if (!name.trim()) {
      toast.error("Name is required")
      return
    }
    setSaving(true)
    try {
      await api.patch("/users/profile", { name: name.trim(), email: email.trim(), avatar_url: avatarUrl })
      await refreshUser()
      toast.success("Profile updated")
    } catch (err: any) {
      toast.error(err.message || "Failed to update profile")
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return <div className="space-y-4 animate-pulse">
      <div className="h-10 bg-muted rounded w-3/4" />
      <div className="h-10 bg-muted rounded w-1/2" />
      <div className="h-10 bg-muted rounded w-2/3" />
    </div>
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <ImageUpload
          bucket="avatars"
          currentImage={avatarUrl}
          onUpload={(url) => {
            setAvatarUrl(url)
            toast.success("Avatar updated")
          }}
          onDelete={() => {
            setAvatarUrl(null)
            toast.success("Avatar removed")
          }}
          variant="avatar"
        />
        <div className="min-w-0">
          <p className="font-semibold text-foreground truncate">{name || "Unnamed User"}</p>
          <Badge variant="secondary" className="mt-1 capitalize">{user?.role || "farmer"}</Badge>
        </div>
      </div>

      <div className="space-y-4">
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

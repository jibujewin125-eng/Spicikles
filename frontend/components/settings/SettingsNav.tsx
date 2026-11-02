"use client"

import { useAuth } from "@/lib/auth"
import { User, Lock, ShoppingBag, Bell, Shield, Palette, HelpCircle, Star, AlertTriangle } from "lucide-react"

export type SettingsSection = "profile" | "password" | "trading" | "notifications" | "security" | "appearance" | "support" | "ratings" | "danger"

interface NavItem {
  id: SettingsSection
  label: string
  icon: typeof User
  roles?: string[]
  danger?: boolean
}

const NAV_ITEMS: NavItem[] = [
  { id: "profile", label: "Profile", icon: User },
  { id: "password", label: "Password", icon: Lock },
  { id: "trading", label: "Trading Preferences", icon: ShoppingBag },
  { id: "notifications", label: "Notifications", icon: Bell },
  { id: "security", label: "Security", icon: Shield },
  { id: "appearance", label: "Appearance", icon: Palette },
  { id: "support", label: "Support & Legal", icon: HelpCircle },
  { id: "ratings", label: "Rate the app", icon: Star },
  { id: "danger", label: "Delete Preferences", icon: AlertTriangle, danger: true },
]

interface Props {
  active: SettingsSection
  onSelect: (section: SettingsSection) => void
}

export default function SettingsNav({ active, onSelect }: Props) {
  const { role } = useAuth()

  return (
    <nav className="space-y-1">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon
        const isActive = active === item.id
        return (
          <button
            key={item.id}
            onClick={() => onSelect(item.id)}
            className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
              isActive
                ? "bg-primary/10 text-primary"
                : item.danger
                ? "text-red-500 hover:bg-red-500/10"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            }`}
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span>{item.label}</span>
          </button>
        )
      })}
    </nav>
  )
}

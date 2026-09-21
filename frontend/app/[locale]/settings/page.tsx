"use client"

import { useState } from "react"
import Link from "next/link"
import { useAuth } from "@/lib/auth"
import { useRouter } from "next/navigation"
import SettingsNav, { type SettingsSection } from "@/components/settings/SettingsNav"
import ProfileSettings from "@/components/settings/ProfileSettings"
import PasswordSettings from "@/components/settings/PasswordSettings"
import NotificationSettings from "@/components/settings/NotificationSettings"
import SecuritySettings from "@/components/settings/SecuritySettings"
import TradingPreferences from "@/components/settings/TradingPreferences"
import AppearanceSettings from "@/components/settings/AppearanceSettings"
import DangerZone from "@/components/settings/DangerZone"
import ProfileCompleteness from "@/components/settings/ProfileCompleteness"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

const SECTION_TITLES: Record<SettingsSection, string> = {
  profile: "Profile",
  password: "Password",
  trading: "Trading Preferences",
  notifications: "Notifications",
  security: "Security",
  appearance: "Appearance & Preferences",
  support: "Support & Legal",
  danger: "Delete Preferences",
}

const SECTION_DESCRIPTIONS: Record<SettingsSection, string> = {
  profile: "Manage your personal information",
  password: "Update your password and manage cooldowns",
  trading: "Set your trading and marketplace preferences",
  notifications: "Control what notifications you receive",
  security: "Two-factor authentication and active sessions",
  appearance: "Theme, language, and regional preferences",
  support: "Help, legal documents, and app information",
  danger: "Irreversible account actions",
}

function SupportSection() {
  return (
    <div className="space-y-4">
      {[
        { label: "Help Center", href: "/contact", desc: "Get help with Spicikles" },
        { label: "Report a Problem", href: "/contact", desc: "Report bugs or issues" },
        { label: "About Spicikles", href: "/about", desc: "Our story, mission, and what we stand for" },
        { label: "Privacy Policy", href: "/legal/privacy", desc: "How we handle your data" },
        { label: "Terms of Service", href: "/legal/terms", desc: "Our terms and conditions" },
      ].map((item) => (
        <Link
          key={item.label}
          href={item.href}
          className="block p-4 border border-border rounded-lg hover:bg-muted/50 transition-colors"
        >
          <p className="text-sm font-medium text-foreground">{item.label}</p>
          <p className="text-xs text-muted-foreground mt-1">{item.desc}</p>
        </Link>
      ))}
      <div className="p-4 border border-border rounded-lg">
        <p className="text-sm font-medium text-foreground">App Version</p>
        <p className="text-xs text-muted-foreground mt-1">Spicikles v1.0.0</p>
      </div>
    </div>
  )
}

export default function SettingsPage() {
  const { user, loading } = useAuth()
  const router = useRouter()
  const [activeSection, setActiveSection] = useState<SettingsSection>("profile")

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="space-y-4 animate-pulse w-full max-w-2xl">
          <div className="h-8 bg-muted rounded w-1/3" />
          <div className="h-64 bg-muted rounded" />
        </div>
      </div>
    )
  }

  if (!user) {
    router.replace("/")
    return null
  }

  const renderContent = () => {
    switch (activeSection) {
      case "profile": return <ProfileSettings />
      case "password": return <PasswordSettings />
      case "trading": return <TradingPreferences />
      case "notifications": return <NotificationSettings />
      case "security": return <SecuritySettings />
      case "appearance": return <AppearanceSettings />
      case "support": return <SupportSection />
      case "danger": return <DangerZone />
      default: return <ProfileSettings />
    }
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-6xl mx-auto px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-8">
          <h1 className="text-2xl font-bold text-foreground">Settings</h1>
          <p className="text-sm text-muted-foreground mt-1">Manage your account and preferences</p>
        </div>

        {/* Mobile: dropdown nav */}
        <div className="lg:hidden mb-6 space-y-4">
          <ProfileCompleteness onNavigate={setActiveSection} />
          <Select value={activeSection} onValueChange={(v) => setActiveSection(v as SettingsSection)}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Select section" />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(SECTION_TITLES).map(([key, label]) => (
                <SelectItem key={key} value={key}>{label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-col lg:flex-row gap-8">
          {/* Desktop: sidebar nav */}
          <aside className="hidden lg:block lg:w-64 shrink-0">
            <div className="sticky top-8 space-y-6">
              <ProfileCompleteness onNavigate={setActiveSection} />
              <SettingsNav active={activeSection} onSelect={setActiveSection} />
            </div>
          </aside>

          {/* Content */}
          <main className="flex-1 min-w-0">
            <Card className="border-border">
              <CardHeader>
                <CardTitle className="text-lg">{SECTION_TITLES[activeSection]}</CardTitle>
                <p className="text-sm text-muted-foreground">{SECTION_DESCRIPTIONS[activeSection]}</p>
              </CardHeader>
              <Separator />
              <CardContent className="pt-6">
                {renderContent()}
              </CardContent>
            </Card>
          </main>
        </div>
      </div>
    </div>
  )
}

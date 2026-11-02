"use client"

import { useEffect, useState } from "react"
import { TransitionLink as Link } from "@/components/navigation/TransitionLink"
import { useAuth } from "@/lib/auth"
import { useNavigationRouter } from "@/components/navigation/useNavigationRouter"
import SettingsNav, { type SettingsSection } from "@/components/settings/SettingsNav"
import ProfileSettings from "@/components/settings/ProfileSettings"
import PasswordSettings from "@/components/settings/PasswordSettings"
import NotificationSettings from "@/components/settings/NotificationSettings"
import SecuritySettings from "@/components/settings/SecuritySettings"
import TradingPreferences from "@/components/settings/TradingPreferences"
import AppearanceSettings from "@/components/settings/AppearanceSettings"
import DangerZone from "@/components/settings/DangerZone"
import ProfileCompleteness from "@/components/settings/ProfileCompleteness"
import { RatingSettings } from "@/components/settings/RatingSettings"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { LifeBuoy, Bug, ShieldCheck, Scale, Info, BadgeCheck, ChevronRight } from "lucide-react"

const SECTION_TITLES: Record<SettingsSection, string> = {
  profile: "Profile",
  password: "Password",
  trading: "Trading Preferences",
  notifications: "Notifications",
  security: "Security",
  appearance: "Appearance & Preferences",
  support: "Support & Legal",
  danger: "Delete Preferences",
  ratings: "Rate the app",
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
  ratings: "Rate Spicikles — your feedback goes straight to the team.",
}

const SUPPORT_GROUPS = [
  {
    label: "Help",
    items: [
      { label: "Help Center", href: "/legal/faq", desc: "Answers to common questions", icon: LifeBuoy },
      { label: "Report a Problem", href: "/contact", desc: "Report bugs or issues", icon: Bug },
    ],
  },
  {
    label: "Legal",
    items: [
      { label: "Privacy Policy", href: "/legal/privacy", desc: "How we handle your data", icon: ShieldCheck },
      { label: "Terms of Service", href: "/legal/terms", desc: "Our terms and conditions", icon: Scale },
    ],
  },
  {
    label: "About",
    items: [
      { label: "About Spicikles", href: "/about", desc: "Our story, mission, and what we stand for", icon: Info },
    ],
  },
]

const GROUP_LABEL = "text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground"

const ROW = "flex items-center gap-3 py-3 transition-colors"

function SupportSection() {
  return (
    <div className="space-y-8">
      {SUPPORT_GROUPS.map((group) => (
        <section key={group.label} className="space-y-2">
          <h3 className={GROUP_LABEL}>{group.label}</h3>
          <ul className="divide-y divide-border">
            {group.items.map((item) => {
              const Icon = item.icon
              return (
                <li key={item.label}>
                  <Link
                    href={item.href}
                    className={`${ROW} group -mx-2 rounded-md px-2 hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-[3px]`}
                  >
                    <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span className="min-w-0">
                      <span className="block text-sm font-medium text-foreground">{item.label}</span>
                      <span className="block text-xs text-muted-foreground">{item.desc}</span>
                    </span>
                    <ChevronRight
                      className="ml-auto size-4 shrink-0 text-muted-foreground/40 transition-colors group-hover:text-brand-text"
                      aria-hidden="true"
                    />
                  </Link>
                </li>
              )
            })}
          </ul>
        </section>
      ))}

      <section className="space-y-2">
        <h3 className={GROUP_LABEL}>App</h3>
        <div className="divide-y divide-border">
          <div className={`${ROW} text-muted-foreground`}>
            <BadgeCheck className="size-4 shrink-0" aria-hidden="true" />
            <span className="min-w-0">
              <span className="block text-sm font-medium">App Version</span>
              <span className="block text-xs text-muted-foreground">Current stable build</span>
            </span>
            <span className="ml-auto font-mono text-xs text-brand-text">v1.0.0</span>
          </div>
        </div>
      </section>
    </div>
  )
}

export default function SettingsPage() {
  const { user, loading } = useAuth()
  const { replace } = useNavigationRouter()
  const [activeSection, setActiveSection] = useState<SettingsSection>("profile")

  useEffect(() => {
    if (!loading && !user) {
      replace("/")
    }
  }, [loading, replace, user])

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
      case "ratings": return <RatingSettings />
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

        {/* Single ProfileCompleteness mount: it leads the mobile column and
            the desktop sidebar without double-firing its API calls. */}
        <div className="flex flex-col lg:flex-row gap-8">
          <aside className="lg:w-64 shrink-0 space-y-4">
            <div className="lg:sticky lg:top-8 space-y-4">
              <ProfileCompleteness onNavigate={setActiveSection} />
              {/* Mobile: dropdown nav */}
              <div className="lg:hidden">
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
              {/* Desktop nav */}
              <div className="hidden lg:block">
                <SettingsNav active={activeSection} onSelect={setActiveSection} />
              </div>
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

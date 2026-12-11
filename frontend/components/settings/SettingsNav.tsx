"use client"

import { useAuth } from "@/lib/auth"
import { useState, useMemo } from "react"
import {
  User,
  Lock,
  ShoppingBag,
  Bell,
  Shield,
  Palette,
  HelpCircle,
  Star,
  AlertTriangle,
  Search,
  ChevronRight,
  CheckCircle2,
  BadgeCheck,
} from "lucide-react"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { ScrollArea } from "@/components/ui/scroll-area"
import { cn } from "@/lib/utils"

export type SettingsSection =
  | "profile"
  | "password"
  | "trading"
  | "notifications"
  | "security"
  | "appearance"
  | "support"
  | "ratings"
  | "danger"

export interface NavItem {
  id: SettingsSection
  label: string
  icon: typeof User
  group: "account" | "preferences" | "support" | "app"
  roles?: string[]
  danger?: boolean
  badge?: string
  badgeVariant?: "success" | "warning" | "info"
}

const NAV_ITEMS: NavItem[] = [
  // Account group
  { id: "profile", label: "Profile", icon: User, group: "account" },
  { id: "password", label: "Password", icon: Lock, group: "account" },
  { id: "security", label: "Security", icon: Shield, group: "account" },

  // Preferences group
  { id: "trading", label: "Trading Preferences", icon: ShoppingBag, group: "preferences" },
  { id: "notifications", label: "Notifications", icon: Bell, group: "preferences" },
  { id: "appearance", label: "Appearance", icon: Palette, group: "preferences" },

  // Support group
  { id: "support", label: "Support & Legal", icon: HelpCircle, group: "support" },

  // App group (bottom)
  { id: "ratings", label: "Rate the app", icon: Star, group: "app" },
  { id: "danger", label: "Delete Preferences", icon: AlertTriangle, group: "app", danger: true },
]

const GROUP_LABELS: Record<NavItem["group"], string> = {
  account: "Account",
  preferences: "Preferences",
  support: "Support & Legal",
  app: "App",
}

const GROUP_ORDER: NavItem["group"][] = ["account", "preferences", "support", "app"]

export interface SettingsNavProps {
  active: SettingsSection
  onSelect: (section: SettingsSection) => void
  className?: string
  showSearch?: boolean
  onSearchChange?: (query: string) => void
  searchQuery?: string
}

export function SettingsNav({
  active,
  onSelect,
  className,
  showSearch = false,
  onSearchChange,
  searchQuery = "",
}: SettingsNavProps) {
  const { role } = useAuth()

  const filteredItems = useMemo(
    () =>
      NAV_ITEMS.filter((item) => !item.roles || item.roles.includes(role)),
    [role],
  )

  const groupedItems = useMemo(
    () =>
      GROUP_ORDER.map((group) => ({
        group,
        label: GROUP_LABELS[group],
        items: filteredItems
          .filter((item) => item.group === group)
          .filter(
            (item) =>
              item.label.toLowerCase().includes(searchQuery.toLowerCase()) ||
              searchQuery === "",
          ),
      })).filter((g) => g.items.length > 0),
    [filteredItems, searchQuery],
  )

  const renderSectionList = () => (
    <>
      {groupedItems.map(({ group, label, items }) => (
        <section key={group} className="space-y-2">
          <h3 className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground px-2">
            {label}
          </h3>
          <ul className="divide-y divide-border" role="list">
            {items.map((item) => {
              const Icon = item.icon
              const isActive = active === item.id
              return (
                <li key={item.id}>
                  <button
                    onClick={() => onSelect(item.id)}
                    className={cn(
                      "w-full flex items-center gap-3 px-3 py-3 rounded-xl text-sm font-medium transition-all duration-200",
                      isActive
                        ? "bg-primary/10 text-primary"
                        : item.danger
                        ? "text-red-500 hover:bg-red-500/10"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground",
                    )}
                    aria-current={isActive ? "page" : undefined}
                  >
                    <span className="flex h-9 w-9 items-center justify-center rounded-lg shrink-0">
                      <Icon className={cn("h-5 w-5", isActive ? "text-primary" : "text-muted-foreground")} />
                    </span>
                    <span className="flex-1 text-left truncate">{item.label}</span>
                    {item.badge && (
                      <span
                        className={cn(
                          "flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0",
                          item.badgeVariant === "success" && "bg-green-500/20 text-green-400",
                          item.badgeVariant === "warning" && "bg-amber-500/20 text-amber-400",
                          item.badgeVariant === "info" && "bg-blue-500/20 text-blue-400",
                        )}
                      >
                        {item.badge}
                      </span>
                    )}
                    <ChevronRight className={cn(
                      "h-4 w-4 shrink-0 text-muted-foreground/40 transition-colors",
                      isActive && "text-brand-text",
                    )} aria-hidden="true" />
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      ))}

      {/* App version at bottom */}
      <div className="pt-4 border-t border-border">
        <div className="flex items-center gap-3 px-3 py-3 text-muted-foreground">
          <BadgeCheck className="size-5 shrink-0" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <span className="block text-sm font-medium text-foreground">App Version</span>
            <span className="block text-xs text-muted-foreground">Current stable build</span>
          </div>
          <span className="font-mono text-xs text-primary">v1.0.0</span>
        </div>
      </div>
    </>
  )

  if (showSearch) {
    return (
      <nav className={cn("space-y-6", className)} aria-label="Settings sections">
        {/* Search input */}
        <div className="px-2">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" aria-hidden="true" />
            <Input
              placeholder="Search settings..."
              value={searchQuery}
              onChange={(e) => onSearchChange?.(e.target.value)}
              className="pl-10 h-10"
              autoComplete="off"
            />
          </div>
        </div>

        {renderSectionList()}
      </nav>
    )
  }

  return (
    <nav className={cn("space-y-6", className)} aria-label="Settings sections">
      {renderSectionList()}
    </nav>
  )
}

/** Mobile-only drawer for section selection with search */
export function SettingsSectionDrawer({
  open,
  onOpenChange,
  active,
  onSelect,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  active: SettingsSection
  onSelect: (section: SettingsSection) => void
}) {
  const { role } = useAuth()
  const [search, setSearch] = useState("")

  const filteredItems = useMemo(
    () =>
      NAV_ITEMS.filter((item) => !item.roles || item.roles.includes(role)),
    [role],
  )

  const groupedItems = useMemo(
    () =>
      GROUP_ORDER.map((group) => ({
        group,
        label: GROUP_LABELS[group],
        items: filteredItems
          .filter((item) => item.group === group)
          .filter(
            (item) =>
              item.label.toLowerCase().includes(search.toLowerCase()) ||
              search === "",
          ),
      })).filter((g) => g.items.length > 0),
    [filteredItems, search],
  )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] w-full max-w-sm sm:max-w-md p-0">
        <DialogHeader className="px-4 py-3 border-b border-border flex items-center gap-2 shrink-0">
          <DialogTitle className="text-lg font-semibold">Settings</DialogTitle>
        </DialogHeader>

        {/* Search */}
        <div className="px-4 py-3 border-b border-border shrink-0">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" aria-hidden="true" />
            <Input
              placeholder="Search settings..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-10 h-10"
              autoFocus
            />
          </div>
        </div>

        {/* Section list */}
        <ScrollArea className="flex-1 min-h-0">
          <div className="py-3 px-2">
            {groupedItems.map(({ group, label, items }) => (
              <section key={group} className="space-y-1 pb-6">
                <h3 className="px-2 text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground mb-2">
                  {label}
                </h3>
                <ul className="space-y-1" role="list">
                  {items.map((item) => {
                    const Icon = item.icon
                    const isActive = active === item.id
                    return (
                      <li key={item.id}>
                        <button
                          onClick={() => {
                            onSelect(item.id)
                            onOpenChange(false)
                          }}
                          className={cn(
                            "w-full flex items-center gap-3 px-3 py-3 rounded-xl text-sm font-medium transition-all duration-200",
                            isActive
                              ? "bg-primary/10 text-primary"
                              : item.danger
                              ? "text-red-500 hover:bg-red-500/10"
                              : "text-muted-foreground hover:bg-muted hover:text-foreground",
                          )}
                        >
                          <span className="flex h-9 w-9 items-center justify-center rounded-lg shrink-0">
                            <Icon className={cn("h-5 w-5", isActive ? "text-primary" : "text-muted-foreground")} />
                          </span>
                          <span className="flex-1 text-left truncate">{item.label}</span>
                          {item.badge && (
                            <span
                              className={cn(
                                "flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0",
                                item.badgeVariant === "success" && "bg-green-500/20 text-green-400",
                                item.badgeVariant === "warning" && "bg-amber-500/20 text-amber-400",
                                item.badgeVariant === "info" && "bg-blue-500/20 text-blue-400",
                              )}
                            >
                              {item.badge}
                            </span>
                          )}
                          {isActive && (
                            <CheckCircle2 className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
                          )}
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </section>
            ))}
          </div>
        </ScrollArea>

        {/* App version at bottom of drawer */}
        <div className="border-t border-border px-4 py-3 shrink-0">
          <div className="flex items-center gap-3 text-muted-foreground">
            <BadgeCheck className="size-5 shrink-0" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <span className="block text-sm font-medium text-foreground">App Version</span>
              <span className="block text-xs text-muted-foreground">Current stable build</span>
            </div>
            <span className="font-mono text-xs text-primary">v1.0.0</span>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
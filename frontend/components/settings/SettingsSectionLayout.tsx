"use client"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import { cn } from "@/lib/utils"

export interface SettingsSectionLayoutProps {
  title: string
  description: string
  children: React.ReactNode
  className?: string
}

export function SettingsSectionLayout({
  title,
  description,
  children,
  className,
}: SettingsSectionLayoutProps) {
  return (
    <Card className={cn("border-border", className)}>
      <CardHeader>
        <CardTitle className="text-lg">{title}</CardTitle>
        <p className="text-sm text-muted-foreground">{description}</p>
      </CardHeader>
      <Separator />
      <CardContent className="pt-6">{children}</CardContent>
    </Card>
  )
}
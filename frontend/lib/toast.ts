"use client";

import { toast } from "sonner";
import type { Notification, NotificationType } from "./types";

const notificationConfig: Record<string, { icon: string; duration: number }> = {
  farmer_interested: { icon: "👨‍🌾", duration: 5000 },
  trader_contacted: { icon: "🤝", duration: 5000 },
  bid_declined: { icon: "✕", duration: 4000 },
  bid_completed: { icon: "✓", duration: 6000 },
  bid_cancelled: { icon: "⊘", duration: 4000 },
  bid_expired: { icon: "⏰", duration: 4000 },
  new_message: { icon: "💬", duration: 5000 },
  system: { icon: "🔔", duration: 4000 },
};

export function showNotificationToast(n: Notification): void {
  const config = notificationConfig[n.type] ?? { icon: "🔔", duration: 4000 };
  toast(
    n.title,
    {
      description: n.body,
      duration: config.duration,
      icon: config.icon,
    }
  );
}

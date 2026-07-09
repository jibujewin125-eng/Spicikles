"use client";

import { Handshake, MessageSquare, XCircle, CheckCircle2, Ban, Clock, Mail, Bell } from "lucide-react";
import { cn } from "@/components/ui/utils";
import type { Notification, NotificationType } from "@/lib/types";

interface NotificationItemProps {
  notification: Notification;
  onMarkRead: (id: string) => void;
  onClick: (notification: Notification) => void;
}

const iconMap: Record<NotificationType, { icon: any; color: string }> = {
  farmer_interested: { icon: Handshake, color: "text-[var(--cardamom-light)]" },
  trader_contacted: { icon: MessageSquare, color: "text-[var(--turmeric-light)]" },
  bid_declined: { icon: XCircle, color: "text-[var(--danger)]" },
  bid_completed: { icon: CheckCircle2, color: "text-[var(--success)]" },
  bid_cancelled: { icon: Ban, color: "text-[var(--danger)]" },
  bid_expired: { icon: Clock, color: "text-muted-foreground" },
  new_message: { icon: Mail, color: "text-[var(--turmeric-light)]" },
  system: { icon: Bell, color: "text-muted-foreground" },
};

function timeAgo(dateString: string): string {
  const now = new Date();
  const date = new Date(dateString);
  const seconds = Math.floor((now.getTime() - date.getTime()) / 1000);

  if (seconds < 60) return "Just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  if (seconds < 604800) return `${Math.floor(seconds / 86400)}d ago`;
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

export function NotificationItem({ notification, onMarkRead, onClick }: NotificationItemProps) {
  const config = iconMap[notification.type] ?? iconMap.system;
  const Icon = config.icon;

  return (
    <button
      onClick={() => {
        if (!notification.is_read) onMarkRead(notification.id);
        onClick(notification);
      }}
      className={cn(
        "w-full flex items-start gap-3 p-3 text-left rounded-lg border-l-2 transition-all duration-150",
        notification.is_read
          ? "bg-transparent border-l-transparent hover:bg-muted/30"
          : "bg-primary/5 border-l-primary hover:bg-primary/10"
      )}
    >
      <div className={cn("mt-0.5 flex-shrink-0", config.color)}>
        <Icon size={16} />
      </div>
      <div className="flex-1 min-w-0">
        <p className={cn(
          "text-sm leading-snug",
          notification.is_read ? "text-muted-foreground" : "text-foreground font-medium"
        )}>
          {notification.title}
        </p>
        <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{notification.body}</p>
        <p className="text-[11px] text-muted-foreground/60 mt-1">{timeAgo(notification.created_at)}</p>
      </div>
      {!notification.is_read && (
        <div className="w-2 h-2 rounded-full bg-primary flex-shrink-0 mt-2" />
      )}
    </button>
  );
}

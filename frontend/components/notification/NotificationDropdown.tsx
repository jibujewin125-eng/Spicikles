"use client";

import { useEffect, useRef, useCallback } from "react";
import { useNavigationRouter } from "@/components/navigation/useNavigationRouter";
import { Bell, CheckCheck, Loader2, Trash2 } from "lucide-react";
import { useNotifications } from "@/lib/NotificationContext";
import { NotificationItem } from "./NotificationItem";
import { EmptyState } from "@/components/ui/emptystate";
import { cn } from "@/components/ui/utils";
import { toast } from "sonner";
import type { Notification } from "@/lib/types";

interface NotificationDropdownProps {
  open: boolean;
  onClose: () => void;
  locale: string;
}

export function NotificationDropdown({ open, onClose, locale }: NotificationDropdownProps) {
  const { notifications, unreadCount, loading, hasMore, markAsRead, markAllAsRead, deleteNotification, clearAll, fetchOlder } = useNotifications();
  const dropdownRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const router = useNavigationRouter();

  // Close on click outside
  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open, onClose]);

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [open, onClose]);

  const handleNotificationClick = useCallback((n: Notification) => {
    const commodity = n.metadata?.commodity;
    const role = n.metadata?.role;

    if (n.type === "new_message") {
      const expressionId = n.metadata?.expression_id;
      if (expressionId) {
        router.push(`/${locale}/messages/inbox/${expressionId}`);
        onClose();
        return;
      }
    }

    if (n.type === "farmer_interested" || n.type === "bid_completed" || n.type === "bid_declined") {
      // Trader notifications — go to bids page
      router.push(`/${locale}/bids`);
    } else if (n.type === "trader_contacted" || n.type === "bid_cancelled" || n.type === "bid_closed" || n.type === "bid_expired") {
      // Farmer notifications — go to dashboard
      router.push(`/${locale}/dashboard`);
    }
    onClose();
  }, [locale, router, onClose]);

  const handleScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 100 && hasMore && !loading) {
      fetchOlder();
    }
  }, [hasMore, loading, fetchOlder]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 md:inset-auto" onClick={onClose}>
      {/* Mobile: full overlay */}
      <div className="md:hidden fixed inset-0 bg-black/50" />

      {/* Panel */}
      <div
        ref={dropdownRef}
        onClick={(e) => e.stopPropagation()}
        className={cn(
          "fixed top-16 right-0 left-0 md:top-auto md:right-4 md:left-auto md:w-[380px]",
          "max-h-[calc(100vh-5rem)] md:max-h-[480px]",
          "bg-[var(--bg-surface)] border border-[var(--border-color)] rounded-b-xl md:rounded-xl",
          "shadow-[0_10px_40px_-10px_rgba(0,0,0,0.5)]",
          "flex flex-col overflow-hidden",
          "animate-in"
        )}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--border-color)]">
          <div className="flex items-center gap-2">
            <Bell size={16} className="text-muted-foreground" />
            <h3 className="text-sm font-semibold text-foreground">Notifications</h3>
            {unreadCount > 0 && (
              <span className="text-[10px] font-bold bg-primary/15 text-primary px-1.5 py-0.5 rounded-full">
                {unreadCount}
              </span>
            )}
          </div>
          {unreadCount > 0 && (
            <button
              onClick={markAllAsRead}
              className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
            >
              <CheckCheck size={14} />
              Mark all read
            </button>
          )}
          {notifications.length > 0 && (
            <button
              onClick={() => {
                clearAll();
                toast.success("Notifications cleared");
              }}
              className="flex items-center gap-1 text-xs text-muted-foreground hover:text-destructive transition-colors"
            >
              <Trash2 size={14} />
              Clear all
            </button>
          )}
        </div>

        {/* Notifications list */}
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          className="flex-1 overflow-y-auto p-2 scrollbar-hide"
        >
          {loading && notifications.length === 0 ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 size={20} className="animate-spin text-muted-foreground" />
            </div>
          ) : notifications.length === 0 ? (
            <EmptyState
              icon={<Bell className="w-6 h-6 text-muted-foreground" />}
              title="No notifications yet"
              description="You'll see activity from your bids and expressions here"
            />
          ) : (
            <div className="space-y-1">
              {notifications.map((n) => (
                <NotificationItem
                  key={n.id}
                  notification={n}
                  onMarkRead={markAsRead}
                  onClick={handleNotificationClick}
                  onDelete={deleteNotification}
                />
              ))}
              {hasMore && (
                <button
                  onClick={fetchOlder}
                  className="w-full py-2 text-xs text-muted-foreground hover:text-foreground transition-colors"
                >
                  Load more
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

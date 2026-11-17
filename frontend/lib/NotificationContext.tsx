"use client";

import { createContext, useContext, useState, useEffect, useCallback, ReactNode, useRef } from "react";
import { useAuth } from "./auth";
import { connectSocket, disconnectSocket, onSocketEvent } from "./socket";
import { showNotificationToast } from "./toast";
import type { Notification } from "./types";

interface NotificationState {
  notifications: Notification[];
  unreadCount: number;
  loading: boolean;
  hasMore: boolean;
  markAsRead: (id: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
  deleteNotification: (id: string) => Promise<void>;
  clearAll: () => Promise<void>;
  fetchOlder: () => Promise<void>;
  refreshNotifications: () => Promise<void>;
}

const NotificationContext = createContext<NotificationState>({
  notifications: [],
  unreadCount: 0,
  loading: true,
  hasMore: false,
  markAsRead: async () => {},
  markAllAsRead: async () => {},
  deleteNotification: async () => {},
  clearAll: async () => {},
  fetchOlder: async () => {},
  refreshNotifications: async () => {},
});

export function NotificationProvider({ children }: { children: ReactNode }) {
  const { user, loading: authLoading } = useAuth();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [hasMore, setHasMore] = useState(false);
  const cursorRef = useRef<string | null>(null);
  const fetchedRef = useRef(false);

  // Fetch notifications (first page or refresh)
  const refreshNotifications = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [listRes, countRes] = await Promise.all([
        fetch("/api/notifications?limit=20", { credentials: "include" }),
        fetch("/api/notifications/unread-count", { credentials: "include" }),
      ]);

      if (listRes.ok) {
        const listData = await listRes.json();
        setNotifications(listData.notifications);
        setHasMore(listData.has_more);
        if (listData.notifications.length > 0) {
          cursorRef.current = listData.notifications[listData.notifications.length - 1].created_at;
        }
      }

      if (countRes.ok) {
        const countData = await countRes.json();
        setUnreadCount(countData.count);
      }
    } catch {
      console.error("Failed to fetch notifications");
    } finally {
      setLoading(false);
    }
  }, [user]);

  // Fetch older notifications (pagination)
  const fetchOlder = useCallback(async () => {
    if (!user || !hasMore || !cursorRef.current) return;
    try {
      const res = await fetch(
        `/api/notifications?limit=20&before=${encodeURIComponent(cursorRef.current)}`,
        { credentials: "include" }
      );
      if (res.ok) {
        const data = await res.json();
        setNotifications((prev) => [...prev, ...data.notifications]);
        setHasMore(data.has_more);
        if (data.notifications.length > 0) {
          cursorRef.current = data.notifications[data.notifications.length - 1].created_at;
        }
      }
    } catch {
      console.error("Failed to fetch older notifications");
    }
  }, [user, hasMore]);

  // Mark single as read (optimistic)
  const markAsRead = useCallback(async (id: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, is_read: true } : n))
    );
    setUnreadCount((prev) => Math.max(0, prev - 1));
    try {
      await fetch(`/api/notifications/${id}/read`, {
        method: "PATCH",
        credentials: "include",
      });
    } catch {
      // On failure, revert optimistic update
      refreshNotifications();
    }
  }, [refreshNotifications]);

  // Mark all as read (optimistic)
  const markAllAsRead = useCallback(async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    setUnreadCount(0);
    try {
      await fetch("/api/notifications/read-all", {
        method: "PATCH",
        credentials: "include",
      });
    } catch {
      refreshNotifications();
    }
  }, [refreshNotifications]);

  // Delete notification (optimistic)
  const deleteNotification = useCallback(async (id: string) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
    setUnreadCount((prev) => {
      const wasUnread = notifications.find((n) => n.id === id && !n.is_read);
      return wasUnread ? Math.max(0, prev - 1) : prev;
    });
    try {
      await fetch(`/api/notifications/${id}`, {
        method: "DELETE",
        credentials: "include",
      });
    } catch {
      refreshNotifications();
    }
  }, [notifications, refreshNotifications]);

  // Delete every notification of this account (optimistic)
  const clearAll = useCallback(async () => {
    setNotifications([]);
    setUnreadCount(0);
    cursorRef.current = null;
    setHasMore(false);
    try {
      const res = await fetch(`/api/notifications`, {
        method: "DELETE",
        credentials: "include",
      });
      if (!res.ok) throw new Error("Could not clear the notifications");
    } catch {
      refreshNotifications();
    }
  }, [refreshNotifications]);

  // Connect socket + fetch initial data when user logs in
  useEffect(() => {
    if (authLoading) return;

    if (!user) {
      disconnectSocket();
      fetchedRef.current = false;
      // The notification list belongs to the signed-in account, so it is
      // cleared when the account goes away. The clearing is deferred by
      // one microtask because a state update made synchronously by an
      // effect forces React into a second render pass before the browser
      // paints.
      let cancelled = false;
      (async () => {
        await Promise.resolve();
        if (cancelled) return;
        setNotifications([]);
        setUnreadCount(0);
        setLoading(false);
      })();
      return () => {
        cancelled = true;
      };
    }

    if (!fetchedRef.current) {
      fetchedRef.current = true;
      connectSocket();
      // The first fetch is started the same way: from a promise callback,
      // so that the state it sets is not part of the effect body.
      void Promise.resolve().then(() => refreshNotifications());
    }

    // Listen for real-time notifications
    const unsub = onSocketEvent("notification", (data: Notification) => {
      setNotifications((prev) => [data, ...prev].slice(0, 50));
      setUnreadCount((prev) => {
        if (!data.is_read) return prev + 1;
        return prev;
      });
      showNotificationToast(data);
    });

    return () => {
      unsub();
    };
  }, [user, authLoading, refreshNotifications]);

  return (
    <NotificationContext.Provider
      value={{
        notifications,
        unreadCount,
        loading,
        hasMore,
        markAsRead,
        markAllAsRead,
        deleteNotification,
        clearAll,
        fetchOlder,
        refreshNotifications,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
}

export const useNotifications = () => useContext(NotificationContext);

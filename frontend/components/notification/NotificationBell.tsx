"use client";

import { useEffect, useRef, useState } from "react";
import { Bell } from "lucide-react";
import { cn } from "@/components/ui/utils";

interface NotificationBellProps {
  unreadCount: number;
  isOpen: boolean;
  onToggle: () => void;
}

export function NotificationBell({ unreadCount, isOpen, onToggle }: NotificationBellProps) {
  const [shaking, setShaking] = useState(false);
  const prevCount = useRef(unreadCount);

  useEffect(() => {
    if (unreadCount > prevCount.current) {
      setShaking(true);
      const timer = setTimeout(() => setShaking(false), 500);
      prevCount.current = unreadCount;
      return () => clearTimeout(timer);
    }
    prevCount.current = unreadCount;
  }, [unreadCount]);

  return (
    <button
      onClick={onToggle}
      className={cn(
        "relative w-9 h-9 rounded-full border flex items-center justify-center transition-all",
        isOpen
          ? "bg-primary/10 border-primary/30 text-primary"
          : "bg-muted/50 border-border text-muted-foreground hover:text-foreground hover:border-foreground/20"
      )}
      aria-label="Notifications"
      aria-expanded={isOpen}
    >
      <Bell size={16} className={shaking ? "text-primary" : ""} />
      {unreadCount > 0 && (
        <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] flex items-center justify-center px-1 text-[10px] font-bold bg-destructive text-destructive-foreground rounded-full border-2 border-background">
          {unreadCount > 9 ? "9+" : unreadCount}
        </span>
      )}
    </button>
  );
}

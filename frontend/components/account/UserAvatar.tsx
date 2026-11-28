"use client";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/components/ui/utils";
import { resolveUploadUrl } from "@/lib/backend-origin";

const SIZES = {
  xs: "w-6 h-6 text-[10px]",
  sm: "w-8 h-8 text-xs",
  md: "w-10 h-10 text-sm",
  lg: "w-16 h-16 text-2xl",
} as const;

interface UserAvatarProps {
  name?: string | null;
  avatar_url?: string | null;
  size?: keyof typeof SIZES;
  className?: string;
}

/**
 * Single shared avatar: image when available, brand initial fallback.
 * Powers sidebar, header, menus and profile surfaces.
 */
export function UserAvatar({ name, avatar_url, size = "sm", className }: UserAvatarProps) {
  const initial = name?.trim().charAt(0).toUpperCase() || "U";
  const resolvedAvatarUrl = resolveUploadUrl(avatar_url);
  return (
    <Avatar className={cn(SIZES[size], "shrink-0", className)}>
      {resolvedAvatarUrl && <AvatarImage src={resolvedAvatarUrl} alt={name || "User"} />}
      <AvatarFallback className="bg-gradient-to-br from-[var(--cardamom)] to-[var(--primary-hover)] text-white font-bold">
        {initial}
      </AvatarFallback>
    </Avatar>
  );
}

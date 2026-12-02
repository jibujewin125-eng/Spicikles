"use client";

import { NotificationPreferences } from "@/components/notifications/NotificationPreferences";

export default function NotificationPreferencesPage() {
  return (
    <div className="min-h-[80vh] px-4 py-12">
      <div className="mx-auto max-w-xl space-y-6">
        <div>
          <h1 className="text-2xl font-extrabold text-foreground">Notification preferences</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Choose which updates reach you. Security messages are always delivered.
          </p>
        </div>
        <NotificationPreferences />
      </div>
    </div>
  );
}

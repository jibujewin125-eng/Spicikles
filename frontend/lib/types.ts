export type NotificationType =
  | "farmer_interested"
  | "trader_contacted"
  | "bid_declined"
  | "bid_completed"
  | "bid_cancelled"
  | "bid_closed"
  | "bid_expired"
  | "new_message"
  | "system";

export interface Notification {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  metadata: Record<string, string>;
  is_read: boolean;
  created_at: string;
}

export interface NotificationPreference {
  push_enabled: boolean;
  email_enabled: boolean;
  sound_enabled: boolean;
  quiet_hours_start: string | null;
  quiet_hours_end: string | null;
}

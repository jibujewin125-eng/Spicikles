"use client";

import { useCallback, useEffect, useState } from "react";
import {
  isPushSubscribed,
  pushSupported,
  subscribeToPush,
  unsubscribeFromPush,
} from "@/lib/push";

export function usePushNotifications(enabled: boolean) {
  const [subscribed, setSubscribed] = useState(false);
  const [supported] = useState(() => pushSupported());
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void isPushSubscribed().then((value) => {
      if (!cancelled) setSubscribed(value);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const enable = useCallback(async () => {
    if (!enabled || !supported) return false;
    setBusy(true);
    try {
      const ok = await subscribeToPush();
      setSubscribed(ok);
      return ok;
    } finally {
      setBusy(false);
    }
  }, [enabled, supported]);

  const disable = useCallback(async () => {
    setBusy(true);
    try {
      const ok = await unsubscribeFromPush();
      setSubscribed(!ok);
    } finally {
      setBusy(false);
    }
  }, []);

  return { supported, subscribed, busy, enable, disable };
}

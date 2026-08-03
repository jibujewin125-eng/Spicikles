"use client";

import { useEffect, useState } from "react";
import { useAnimatedCounter } from "@/lib/useAnimatedCounter";

interface AnimatedNumberProps {
  value: number;
  duration?: number;
  delay?: number;
  className?: string;
  prefix?: string;
  suffix?: string;
}

export function AnimatedNumber({
  value,
  duration = 1200,
  delay = 0,
  className = "",
  prefix = "",
  suffix = "",
}: AnimatedNumberProps) {
  const [enabled, setEnabled] = useState(delay <= 0);
  const { count } = useAnimatedCounter(value, duration, enabled);

  useEffect(() => {
    if (delay <= 0) return;
    const t = setTimeout(() => setEnabled(true), delay);
    return () => clearTimeout(t);
  }, [delay]);

  return (
    <span className={className} aria-label={`${prefix}${value.toLocaleString()}${suffix}`}>
      {prefix}
      {count.toLocaleString()}
      {suffix}
    </span>
  );
}

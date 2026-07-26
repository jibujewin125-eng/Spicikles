"use client";
import { useEffect, useState } from "react";

export function useAnimatedCounter(
  end: number,
  duration: number = 1600,
  startOnMount: boolean = true
) {
  const [count, setCount] = useState(0);
  const [started, setStarted] = useState(false);

  const start = () => setStarted(true);

  useEffect(() => {
    if (startOnMount) setStarted(true);
  }, [startOnMount]);

  useEffect(() => {
    if (!started) return;
    let startTime: number | null = null;
    let frame: number;

    const animate = (timestamp: number) => {
      if (!startTime) startTime = timestamp;
      const progress = Math.min((timestamp - startTime) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setCount(Math.floor(eased * end));
      if (progress < 1) {
        frame = requestAnimationFrame(animate);
      }
    };

    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [started, end, duration]);

  return { count, start };
}

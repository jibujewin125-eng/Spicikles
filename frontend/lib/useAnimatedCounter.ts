"use client";
import { useEffect, useState } from "react";

export function useAnimatedCounter(
  end: number,
  duration: number = 1600,
  startOnMount: boolean = true
) {
  const [count, setCount] = useState(0);
  // The counter starts with the mount decision rather than being told to
  // start from an effect: a state update made synchronously by an effect
  // forces React into a second render pass before the browser paints.
  const [started, setStarted] = useState(startOnMount);
  const [lastStartOnMount, setLastStartOnMount] = useState(startOnMount);

  const start = () => setStarted(true);

  // Switching `startOnMount` on starts the animation; switching it off
  // does not stop one that has already started, exactly as before.
  if (startOnMount !== lastStartOnMount) {
    setLastStartOnMount(startOnMount);
    if (startOnMount) setStarted(true);
  }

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

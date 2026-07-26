"use client";
import { useScrollReveal } from "@/lib/useScrollReveal";

interface ScrollRevealProps {
  children: React.ReactNode;
  className?: string;
  delay?: 1 | 2 | 3;
  threshold?: number;
}

export function ScrollReveal({ children, className = "", delay, threshold }: ScrollRevealProps) {
  const { ref, isVisible } = useScrollReveal({ threshold });
  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}

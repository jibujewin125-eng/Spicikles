'use client';
import React from 'react';

interface BrandLogoProps {
  variant?: 'full' | 'symbol' | 'wordmark';
  className?: string;
  size?: number;
}

export function BrandLogo({ variant = 'full', className = '', size = 32 }: BrandLogoProps) {
  const oliveGreen = "var(--brand-olive, #6B7F3A)";
  const warmWhite = "var(--brand-warm-white, #F3F3E9)";

  // A geometric representation of the SpicyIN emblem
  const symbol = (
    <svg width={size} height={size} viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" className="flex-shrink-0">
      <path d="M50 90C72.0914 90 90 72.0914 90 50C90 39.5768 86.0152 30.0838 79.4005 23.0189C74.6293 25.7944 64.9351 31.7915 54.9126 38.3846C49.914 41.6732 46.2573 45.4746 45 49.6586H25C26.1751 35.8504 37.7667 25 52 25V10C29.9086 10 10 27.9086 10 50C10 60.4232 13.9848 69.9162 20.5995 76.9811C25.3707 74.2056 35.0649 68.2085 45.0874 61.6154C50.086 58.3268 53.7427 54.5254 55 50.3414H75C73.8249 64.1496 62.2333 75 48 75V90Z" fill={oliveGreen}/>
      <path d="M70.5 45L88.5 45C86.7214 36.4673 82.2036 29.1352 75.8796 24.1205L70.5 45Z" fill={oliveGreen}/>
      <path d="M29.5 55L11.5 55C13.2786 63.5327 17.7964 70.8648 24.1204 75.8795L29.5 55Z" fill={oliveGreen}/>
      <path d="M79 21.5L62.5 31.5L75.5 35L79 21.5Z" fill={oliveGreen}/>
      <path d="M21 78.5L37.5 68.5L24.5 65L21 78.5Z" fill={oliveGreen}/>
    </svg>
  );

  const wordmark = (
    <div className="flex items-baseline font-bold tracking-tight" style={{ fontFamily: "var(--font-body), sans-serif", fontSize: size * 0.85, lineHeight: 1 }}>
      <span style={{ color: warmWhite }}>Spicy</span>
      <span style={{ color: oliveGreen }}>IN</span>
    </div>
  );

  if (variant === 'symbol') {
    return <div className={`inline-flex items-center justify-center ${className}`}>{symbol}</div>;
  }

  if (variant === 'wordmark') {
    return <div className={`inline-flex items-center justify-center ${className}`}>{wordmark}</div>;
  }

  return (
    <div className={`inline-flex items-center gap-2.5 ${className}`}>
      {symbol}
      {wordmark}
    </div>
  );
}

'use client';
import React, { useState, useRef } from 'react'

const ERROR_IMG_SRC =
  'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iODgiIGhlaWdodD0iODgiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyIgc3Ryb2tlPSIjMDAwIiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBvcGFjaXR5PSIuMyIgZmlsbD0ibm9uZSIgc3Ryb2tlLXdpZHRoPSIzLjciPjxyZWN0IHg9IjE2IiB5PSIxNiIgd2lkdGg9IjU2IiBoZWlnaHQ9IjU2IiByeD0iNiIvPjxwYXRoIGQ9Im0xNiA1OCAxNi0xOCAzMiAzMiIvPjxjaXJjbGUgY3g9IjUzIiBjeT0iMzUiIHI9IjciLz48L3N2Zz4KCg=='

interface ImageWithFallbackProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  fallbackSrc?: string;
}

export function ImageWithFallback({ src, alt, style, className, fallbackSrc, ...rest }: ImageWithFallbackProps) {
  const [didError, setDidError] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [lastSrc, setLastSrc] = useState(src)
  const imgRef = useRef<HTMLImageElement>(null)

  if (src !== lastSrc) {
    setLastSrc(src)
    setLoaded(false)
    setDidError(false)
  }

  const handleError = () => {
    setDidError(true)
  }

  const handleLoad = () => {
    setLoaded(true)
  }

  const hasValidSrc = typeof src === "string" && src.trim().length > 0;

  if (!hasValidSrc || didError) {
    return (
      <div
        className={`inline-block bg-muted/30 text-center align-middle ${className ?? ''}`}
        style={style}
      >
        <div className="flex items-center justify-center w-full h-full">
          {/* eslint-disable-next-line @next/next/no-img-element -- error placeholder data: URL; next/image has nothing to optimize here */}
          <img src={fallbackSrc || ERROR_IMG_SRC} alt="Image unavailable" {...rest} />
        </div>
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element -- this wrapper exists to render arbitrary, not-necessarily-whitelisted remote srcs and degrade gracefully via onError; next/image would hard-throw on unconfigured hosts
    <img
      ref={imgRef}
      src={src}
      alt={alt}
      className={className}
      style={{
        ...style,
        opacity: loaded ? (style?.opacity ?? 1) : 0,
        transition: 'opacity 0.3s ease-in-out',
      }}
      loading="lazy"
      {...rest}
      onError={handleError}
      onLoad={handleLoad}
    />
  )
}

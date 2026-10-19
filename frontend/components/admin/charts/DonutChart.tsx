"use client";

import { useMemo, useState } from "react";

interface DonutChartProps {
  data: { label: string; value: number; color: string }[];
  size?: number;
  strokeWidth?: number;
  title?: string;
  className?: string;
}

export function DonutChart({
  data,
  size = 160,
  strokeWidth = 24,
  title,
  className = "",
}: DonutChartProps) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const radius = (size - strokeWidth) / 2;
  const center = size / 2;
  const circumference = 2 * Math.PI * radius;

  const total = useMemo(() => data.reduce((sum, d) => sum + d.value, 0), [data]);

  const segments = useMemo(() => {
    if (!data.length || total <= 0) return [];
    const offsets: number[] = [];
    let cumulative = 0;
    for (const d of data) {
      offsets.push(cumulative);
      cumulative += (d.value / total) * circumference;
    }
    return data.map((d, i) => ({
      ...d,
      offset: offsets[i],
      length: (d.value / total) * circumference,
      percentage: Math.round((d.value / total) * 100),
    }));
  }, [data, total, circumference]);

  // All-zero (or empty) data would divide by zero below and produce NaN
  // dash lengths — render an empty ring with a fallback instead.
  if (!data.length || total <= 0) {
    return (
      <div className={`relative ${className}`}>
        {title && (
          <div className="text-xs font-medium text-[var(--text-secondary)] mb-3">{title}</div>
        )}
        <div className="flex items-center gap-4">
          <svg
            width={size}
            height={size}
            viewBox={`0 0 ${size} ${size}`}
            role="img"
            aria-label={title || "Donut chart"}
          >
            <circle
              cx={center}
              cy={center}
              r={radius}
              fill="none"
              stroke="var(--bg-elevated)"
              strokeWidth={strokeWidth}
            />
            <text
              x={center}
              y={center - 6}
              textAnchor="middle"
              fill="#f5f5f4"
              fontSize={18}
              fontWeight={700}
            >
              0
            </text>
            <text
              x={center}
              y={center + 12}
              textAnchor="middle"
              fill="#78716c"
              fontSize={10}
            >
              No data
            </text>
          </svg>
        </div>
      </div>
    );
  }

  return (
    <div className={`relative ${className}`}>
      {title && (
        <div className="text-xs font-medium text-[var(--text-secondary)] mb-3">{title}</div>
      )}
      <div className="flex items-center gap-4">
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          role="img"
          aria-label={title || "Donut chart"}
        >
          <circle
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            stroke="var(--bg-elevated)"
            strokeWidth={strokeWidth}
          />

          {segments.map((seg, i) => (
            <circle
              key={i}
              cx={center}
              cy={center}
              r={radius}
              fill="none"
              stroke={seg.color}
              strokeWidth={hoveredIndex === i ? strokeWidth + 4 : strokeWidth}
              strokeDasharray={`${seg.length} ${circumference - seg.length}`}
              strokeDashoffset={-seg.offset}
              strokeLinecap="round"
              transform={`rotate(-90 ${center} ${center})`}
              className="transition-all duration-200 cursor-pointer"
              opacity={hoveredIndex !== null && hoveredIndex !== i ? 0.5 : 1}
              onMouseEnter={() => setHoveredIndex(i)}
              onMouseLeave={() => setHoveredIndex(null)}
            />
          ))}

          <text
            x={center}
            y={center - 6}
            textAnchor="middle"
            fill="#f5f5f4"
            fontSize={18}
            fontWeight={700}
          >
            {total.toLocaleString()}
          </text>
          <text
            x={center}
            y={center + 12}
            textAnchor="middle"
            fill="#78716c"
            fontSize={10}
          >
            Total
          </text>
        </svg>

        <div className="flex flex-col gap-1.5">
          {segments.map((seg, i) => (
            <div
              key={i}
              className={`flex items-center gap-2 text-xs cursor-pointer transition-opacity duration-150 ${
                hoveredIndex !== null && hoveredIndex !== i ? "opacity-50" : "opacity-100"
              }`}
              onMouseEnter={() => setHoveredIndex(i)}
              onMouseLeave={() => setHoveredIndex(null)}
            >
              <div
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: seg.color }}
              />
              <span className="text-[var(--text-secondary)]">{seg.label}</span>
              <span className="text-[var(--text-primary)] font-semibold ml-auto">{seg.percentage}%</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

import * as React from "react"
import { cn } from "@/lib/utils"

interface ProgressProps extends Omit<React.HTMLAttributes<HTMLDivElement>, "aria-valuenow"> {
  /** Completion from 0 to 100. Omit when the duration is unknown. */
  value?: number
  /** Shows an honest indeterminate bar when the API gives no percentage. */
  indeterminate?: boolean
  /** Accessible name, e.g. "Uploading photo". */
  label?: string
  ref?: React.Ref<HTMLDivElement>
}

function Progress({
  className,
  value,
  indeterminate = false,
  label,
  ref,
  ...props
}: ProgressProps) {
  const clamped = Math.min(100, Math.max(0, value ?? 0))
  const unknown = indeterminate || value === undefined

  return (
    <div
      ref={ref}
      role="progressbar"
      aria-label={label ?? "Progress"}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={unknown ? undefined : Math.round(clamped)}
      aria-valuetext={unknown ? "In progress" : `${Math.round(clamped)} percent`}
      className={cn(
        "relative h-2 w-full overflow-hidden rounded-full bg-secondary",
        className,
      )}
      {...props}
    >
      <div
        className={cn(
          "h-full rounded-full bg-brand-600",
          unknown
            ? "progress-indeterminate"
            : "w-full transition-transform duration-150",
        )}
        style={unknown ? undefined : { transform: `translateX(-${100 - clamped}%)` }}
      />
    </div>
  )
}

export { Progress }

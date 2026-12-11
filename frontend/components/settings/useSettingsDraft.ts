"use client"

import { useEffect, useRef, useCallback } from "react"

interface UseSettingsDraftOptions<T> {
  sectionKey: string
  initialData: T
  onDataChange?: (data: T) => void
  debounceMs?: number
}

/**
 * Hook for preserving form drafts in localStorage
 * Automatically saves to localStorage on change and restores on mount
 */
export function useSettingsDraft<T extends Record<string, any>>({
  sectionKey,
  initialData,
  onDataChange,
  debounceMs = 500,
}: UseSettingsDraftOptions<T>) {
  const storageKey = `settings-draft-${sectionKey}`
  const debounceRef = useRef<NodeJS.Timeout | null>(null)
  const isRestoringRef = useRef(false)

  // Load draft from localStorage on mount
  useEffect(() => {
    try {
      const stored = localStorage.getItem(storageKey)
      if (stored) {
        const parsed = JSON.parse(stored)
        // Only restore if there's actual data (not just initial empty state)
        const hasData = Object.values(parsed).some(
          (v) => v !== "" && v !== null && v !== undefined && (Array.isArray(v) ? v.length > 0 : true),
        )
        if (hasData) {
          isRestoringRef.current = true
          onDataChange?.(parsed as T)
        }
      }
    } catch (e) {
      console.warn(`[useSettingsDraft] Failed to restore draft for ${sectionKey}:`, e)
    }
  }, [sectionKey, storageKey, onDataChange])

  // Save draft to localStorage with debounce
  const saveDraft = useCallback(
    (data: T) => {
      if (isRestoringRef.current) {
        isRestoringRef.current = false
        return
      }

      if (debounceRef.current) {
        clearTimeout(debounceRef.current)
      }

      debounceRef.current = setTimeout(() => {
        try {
          // Only save if different from initial (avoid cluttering storage)
          const hasChanges = Object.keys(data).some(
            (k) => data[k] !== initialData[k] && data[k] !== "" && data[k] !== null,
          )
          if (hasChanges) {
            localStorage.setItem(storageKey, JSON.stringify(data))
          } else {
            localStorage.removeItem(storageKey)
          }
        } catch (e) {
          console.warn(`[useSettingsDraft] Failed to save draft for ${sectionKey}:`, e)
        }
      }, debounceMs)
    },
    [sectionKey, storageKey, initialData, debounceMs],
  )

  // Clear draft (call on successful submit)
  const clearDraft = useCallback(() => {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current)
    }
    try {
      localStorage.removeItem(storageKey)
    } catch (e) {
      console.warn(`[useSettingsDraft] Failed to clear draft for ${sectionKey}:`, e)
    }
  }, [sectionKey, storageKey])

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current)
      }
    }
  }, [])

  return { saveDraft, clearDraft }
}
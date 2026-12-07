"use client"

import { useCallback, useSyncExternalStore } from "react"
import { DEFAULT_SOURCE, getSource } from "@/lib/sources"

const STORAGE_KEY = "culturehub-source"
const listeners = new Set<() => void>()

function subscribe(onChange: () => void) {
  listeners.add(onChange)
  window.addEventListener("storage", onChange)
  return () => {
    listeners.delete(onChange)
    window.removeEventListener("storage", onChange)
  }
}

function getSnapshot(): string {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved && getSource(saved)) return saved
  } catch {}
  return DEFAULT_SOURCE
}

/** The server the viewer picked last, remembered across visits and tabs. */
export function usePreferredSource() {
  const source = useSyncExternalStore(subscribe, getSnapshot, () => DEFAULT_SOURCE)

  const setSource = useCallback((id: string) => {
    try {
      localStorage.setItem(STORAGE_KEY, id)
    } catch {}
    for (const l of listeners) l()
  }, [])

  return [source, setSource] as const
}

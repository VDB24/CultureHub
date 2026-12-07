"use client"

import { useCallback, useEffect, useState } from "react"
import { getSources } from "@/lib/sources"

/**
 * Server health is checked from the viewer's own browser, not from our backend.
 *
 * Embed hosts sit behind Cloudflare bot protection, and some are DNS-blocked by
 * ISPs. A probe from the backend got a bare 403/404 for hosts that play fine in
 * the browser, so working servers were marked "Offline" and the player failed
 * over away from them. A `no-cors` request from the browser only resolves if the
 * viewer can reach the host, which is what decides whether the iframe will load.
 */

export type SourceHealth = "checking" | "online" | "offline"

export interface SourceStatus {
  health: SourceHealth
  ms?: number
}

const CACHE_KEY = "culturehub-source-status-v2"
const CACHE_TTL = 180_000
const PROBE_TIMEOUT = 7_000

type StatusMap = Record<string, SourceStatus>

let current: StatusMap = {}
let checkedAt = 0
let inFlight: Promise<void> | null = null
const listeners = new Set<(s: StatusMap) => void>()

function emit() {
  for (const l of listeners) l(current)
}

function readCache(): boolean {
  try {
    const raw = sessionStorage.getItem(CACHE_KEY)
    if (!raw) return false
    const parsed = JSON.parse(raw) as { data: StatusMap; ts: number }
    if (Date.now() - parsed.ts > CACHE_TTL) return false
    current = parsed.data
    checkedAt = parsed.ts
    return true
  } catch {
    return false
  }
}

function writeCache() {
  try {
    sessionStorage.setItem(CACHE_KEY, JSON.stringify({ data: current, ts: checkedAt }))
  } catch {}
}

async function probe(origin: string): Promise<SourceStatus> {
  const start = performance.now()
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), PROBE_TIMEOUT)
  try {
    await fetch(`${origin}/`, {
      method: "HEAD",
      mode: "no-cors",
      cache: "no-store",
      credentials: "omit",
      signal: ctrl.signal,
    })
    return { health: "online", ms: Math.round(performance.now() - start) }
  } catch {
    return { health: "offline" }
  } finally {
    clearTimeout(timer)
  }
}

function runChecks(force = false): Promise<void> {
  if (inFlight) return inFlight
  if (!force && (Date.now() - checkedAt < CACHE_TTL || readCache())) {
    emit()
    return Promise.resolve()
  }

  const sources = getSources()
  current = Object.fromEntries(sources.map((s) => [s.id, { health: "checking" as const }]))
  emit()

  inFlight = Promise.all(
    sources.map(async (s) => {
      const result = await probe(s.origin)
      current = { ...current, [s.id]: result }
      emit()
    }),
  ).then(() => {
    checkedAt = Date.now()
    writeCache()
    inFlight = null
  })
  return inFlight
}

export function useSourceStatus() {
  const [statuses, setStatuses] = useState<StatusMap>(current)

  useEffect(() => {
    listeners.add(setStatuses)
    runChecks()
    return () => {
      listeners.delete(setStatuses)
    }
  }, [])

  const recheck = useCallback(() => runChecks(true), [])

  const healthOf = useCallback(
    (id: string): SourceHealth => statuses[id]?.health ?? "checking",
    [statuses],
  )

  return { statuses, healthOf, recheck }
}

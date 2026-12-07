"use client"

import { useEffect, useRef, useCallback, useState, useMemo, useSyncExternalStore } from "react"
import { useContinueWatching } from "@/hooks/useContinueWatching"
import { useSourceStatus } from "@/hooks/useSourceStatus"
import { getSource, getSources, isSourceOrigin, DEFAULT_SOURCE } from "@/lib/sources"
import type { ContinueWatchingItem } from "@/lib/types"
import { AlertTriangle, ArrowLeftRight, X } from "lucide-react"
import { cn } from "@/lib/utils"

const PROGRESS_KEY = "culturehub-progress"

const noopSubscribe = () => () => {}
/** False during the server render and hydration, true afterwards. */
function useIsClient() {
  return useSyncExternalStore(noopSubscribe, () => true, () => false)
}

interface VideoPlayerProps {
  tmdbId: number
  mediaType: "movie" | "tv"
  season?: number
  episode?: number
  title?: string
  posterPath?: string | null
  dub?: string
  sub?: string
  quality?: string
  autoPlay?: boolean
  fill?: boolean
  className?: string
  source?: string
  /** Called when the player switches to a backup server on its own. */
  onSourceFallback?: (sourceId: string) => void
}

/** Saved position (seconds) for this title, if it is worth resuming. */
function readResumePoint(tmdbId: number, mediaType: "movie" | "tv", season: number, episode: number): number {
  try {
    const raw = localStorage.getItem(PROGRESS_KEY)
    if (!raw) return 0
    const item = (JSON.parse(raw) as Record<string, ContinueWatchingItem>)[tmdbId]
    if (!item || item.type !== mediaType) return 0
    if (
      mediaType === "tv" &&
      (item.last_season_watched !== String(season) || item.last_episode_watched !== String(episode))
    ) {
      return 0
    }
    const { watched, duration } = item.progress
    if (watched < 30 || duration <= 0 || watched / duration > 0.95) return 0
    return Math.floor(watched)
  } catch {
    return 0
  }
}

export function VideoPlayer({
  tmdbId,
  mediaType,
  season,
  episode,
  title = "",
  posterPath,
  dub,
  sub,
  quality,
  autoPlay = true,
  fill,
  className,
  source = DEFAULT_SOURCE,
  onSourceFallback,
}: VideoPlayerProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const { addItem } = useContinueWatching()
  const { healthOf } = useSourceStatus()
  const isClient = useIsClient()
  const [fallback, setFallback] = useState<{ from: string; to: string } | null>(null)
  const [toastDismissed, setToastDismissed] = useState<string | null>(null)
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null)

  const seasonNum = season || 1
  const episodeNum = episode || 1
  const titleKey = `${mediaType}:${tmdbId}:${seasonNum}:${episodeNum}`

  // Resume point comes from localStorage, so it is read on the client only, and
  // pinned per title: progress saved while watching must not rewrite the URL.
  const resumeAt = useMemo(
    () => (isClient ? readResumePoint(tmdbId, mediaType, seasonNum, episodeNum) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isClient, titleKey],
  )

  // A fallback only applies to the source it replaced.
  const effectiveSource = fallback && fallback.from === source ? fallback.to : source

  // Fail over only when the chosen server is confirmed unreachable from this
  // browser. The choice is pinned, so a later recheck never swaps the player
  // out mid-playback. (State adjusted during render, as React recommends.)
  if (healthOf(source) === "offline" && fallback?.from !== source) {
    const backup = getSources().find((s) => s.id !== source && healthOf(s.id) === "online")
    if (backup) setFallback({ from: source, to: backup.id })
  }

  const fallbackTo = fallback && fallback.from === source ? fallback.to : null
  useEffect(() => {
    if (fallbackTo) onSourceFallback?.(fallbackTo)
  }, [fallbackTo, onSourceFallback])

  const src = useMemo(() => {
    const config = getSource(effectiveSource)
    if (!config || resumeAt === null) return ""

    const params: Record<string, string> = {}

    if (effectiveSource === "anthra") {
      if (autoPlay) params.autoplay = "1"
      if (resumeAt > 0) params.t = String(resumeAt)
    } else if (autoPlay) {
      params.autoPlay = "true"
    }

    if (effectiveSource === "videasy") {
      params.overlay = "true"
      if (dub) params.dub = dub
      if (sub) params.sub = sub
      if (quality && quality !== "auto") params.q = quality
      if (title) params.title = title
    }

    if (effectiveSource === "peachify") {
      params.cast = "hide"
      if (dub) params.dub = dub
      if (sub) params.sub = sub
      if (quality && quality !== "auto") params.q = quality
    }

    if (effectiveSource === "vidcore") {
      params.chromecast = "true"
      if (sub) params.sub = sub
      if (title) params.title = title
      if (posterPath) params.poster = posterPath
    }

    return mediaType === "movie"
      ? config.buildMovieUrl(tmdbId, params)
      : config.buildTVUrl(tmdbId, seasonNum, episodeNum, params)
  }, [tmdbId, mediaType, seasonNum, episodeNum, dub, sub, quality, autoPlay, effectiveSource, title, posterPath, resumeAt])

  // The loading veil shows until the current URL has loaded.
  const loaded = src !== "" && loadedSrc === src

  const handleLoad = useCallback(() => {
    setLoadedSrc(src)
    if (effectiveSource === "anthra") {
      const config = getSource("anthra")
      iframeRef.current?.contentWindow?.postMessage(
        { v: 1, source: "anthra-host", type: "hello" },
        config!.origin,
      )
    }
  }, [effectiveSource, src])

  useEffect(() => {
    const config = getSource(effectiveSource)
    if (!config) return

    const save = (watched: number, duration: number, extra?: Partial<ContinueWatchingItem>) => {
      if (!(watched > 0 && duration > 0)) return
      const item: ContinueWatchingItem = {
        id: tmdbId,
        type: mediaType,
        title,
        poster_path: posterPath || null,
        progress: { watched, duration },
      }
      if (mediaType === "tv") {
        item.last_season_watched = String(seasonNum)
        item.last_episode_watched = String(episodeNum)
      }
      addItem({ ...item, ...extra })
    }

    const handleMessage = (event: MessageEvent) => {
      if (!isSourceOrigin(config, event.origin)) return
      if (iframeRef.current && event.source !== iframeRef.current.contentWindow) return
      const data = event.data

      if (effectiveSource === "anthra") {
        if (data?.v !== 1 || data.source !== "anthra" || data.type !== "state") return
        const extra: Partial<ContinueWatchingItem> = {}
        // The player can advance to the next episode on its own.
        if (mediaType === "tv" && data.seasonNumber != null && data.episodeNumber != null) {
          extra.last_season_watched = String(data.seasonNumber)
          extra.last_episode_watched = String(data.episodeNumber)
        }
        save(Number(data.currentTime), Number(data.duration), extra)
        return
      }

      if (effectiveSource === "videasy") {
        if (data?.id && (data.type === "movie" || data.type === "tv" || data.type === "anime")) {
          const extra: Partial<ContinueWatchingItem> = { title: title || data.title || "" }
          if (data.season != null && data.episode != null) {
            extra.last_season_watched = String(data.season)
            extra.last_episode_watched = String(data.episode)
          }
          save(Number(data.progress), Number(data.duration), extra)
        }
        return
      }

      if (effectiveSource === "peachify") {
        if (data?.type === "MEDIA_DATA" && data.data) {
          const entry = data.data[tmdbId]
          const item: ContinueWatchingItem = {
            id: tmdbId,
            type: mediaType,
            title: title || entry?.title || "",
            poster_path: posterPath || entry?.poster_path || null,
            progress: entry?.progress || { watched: 0, duration: 0 },
          }
          if (mediaType === "tv") {
            item.last_season_watched = String(seasonNum)
            item.last_episode_watched = String(episodeNum)
            item.show_progress = entry?.show_progress
          }
          addItem(item)
        }
        return
      }

      if (effectiveSource === "vidcore") {
        if (data?.type === "PLAYER_EVENT") {
          const ev = data.data
          if (ev?.event === "timeupdate" && ev.currentTime != null && ev.duration != null) {
            save(Number(ev.currentTime), Number(ev.duration))
          }
        }
      }
    }

    window.addEventListener("message", handleMessage)
    return () => window.removeEventListener("message", handleMessage)
  }, [tmdbId, mediaType, seasonNum, episodeNum, title, posterPath, effectiveSource, addItem])

  const config = getSource(effectiveSource)
  const fromName = fallback ? getSource(fallback.from)?.name ?? fallback.from : ""

  return (
    <div
      className={cn(
        "relative bg-black overflow-hidden",
        fill ? "w-full h-full" : "w-full aspect-video rounded-xl",
        className,
      )}
    >
      {config ? (
        <>
          {src && (
            <iframe
              key={src}
              ref={iframeRef}
              src={src}
              onLoad={handleLoad}
              className={cn(
                "absolute inset-0 w-full h-full border-0 transition-opacity duration-500",
                loaded ? "opacity-100" : "opacity-0",
              )}
              allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
              title={title || `${mediaType} player`}
            />
          )}

          {/* Loading veil */}
          <div
            className={cn(
              "absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 bg-black transition-opacity duration-500",
              loaded ? "opacity-0 pointer-events-none" : "opacity-100",
            )}
            aria-hidden={loaded}
          >
            {posterPath && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={`https://image.tmdb.org/t/p/w342${posterPath}`}
                alt=""
                className="absolute inset-0 w-full h-full object-cover opacity-20 blur-2xl scale-110"
              />
            )}
            <div className="relative w-10 h-10 rounded-full border-2 border-white/10 border-t-primary animate-spin" />
            <p className="relative text-sm text-zinc-400">
              Connecting to <span className="text-zinc-200 font-medium">{config.name}</span>…
            </p>
          </div>
        </>
      ) : (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3">
          <AlertTriangle className="w-10 h-10 text-zinc-600" />
          <p className="text-white font-semibold">No servers available</p>
          <p className="text-sm text-zinc-500">Try again in a few minutes.</p>
        </div>
      )}

      {fallbackTo && toastDismissed !== source && (
        <div
          key={source}
          role="status"
          className="animate-toast absolute top-4 left-1/2 -translate-x-1/2 z-30 max-w-[92%] pl-3 pr-1.5 py-1.5 rounded-full border border-white/10 glass-deep text-xs sm:text-sm text-zinc-200 flex items-center gap-2 shadow-apple-card"
        >
          <ArrowLeftRight className="w-4 h-4 text-amber-400 shrink-0" />
          <span className="truncate">
            {fromName} isn&apos;t reachable — playing on {config?.name}
          </span>
          <button
            onClick={() => setToastDismissed(source)}
            className="shrink-0 p-1 rounded-full hover:bg-white/10 text-zinc-400"
            aria-label="Dismiss"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  )
}

"use client"

import { use } from "react"
import Link from "next/link"
import { useTVDetails } from "@/hooks/useTMDB"
import { WatchShell } from "@/components/WatchShell"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { cn } from "@/lib/utils"

const navButton =
  "flex items-center justify-center gap-1 h-9 rounded-full border border-white/10 bg-white/[0.06] text-xs font-medium text-zinc-200 transition-colors"

export default function WatchTVPage({
  params,
}: {
  params: Promise<{ id: string; season: string; episode: string }>
}) {
  const { id, season, episode } = use(params)
  const tvId = Number(id)
  const seasonNum = Number(season)
  const episodeNum = Number(episode)

  const { data: show, isLoading } = useTVDetails(tvId)

  if (isLoading) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black">
        <div className="w-10 h-10 rounded-full border-2 border-white/10 border-t-primary animate-spin" />
      </div>
    )
  }

  if (!show) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-black">
        <p className="text-zinc-500">Show not found</p>
      </div>
    )
  }

  const prevEpisode = episodeNum > 1 ? `/watch/tv/${tvId}/${seasonNum}/${episodeNum - 1}` : null
  const nextEpisode = `/watch/tv/${tvId}/${seasonNum}/${episodeNum + 1}`
  const code = `S${String(seasonNum).padStart(2, "0")}E${String(episodeNum).padStart(2, "0")}`

  const episodeNav = (
    <nav className="shrink-0 flex items-center gap-1.5" aria-label="Episodes">
      {prevEpisode ? (
        <Link href={prevEpisode} className={cn(navButton, "w-9 sm:w-auto sm:pl-2 sm:pr-3 hover:bg-white/[0.12]")} aria-label="Previous episode">
          <ChevronLeft className="w-4 h-4" />
          <span className="hidden sm:inline">Prev</span>
        </Link>
      ) : (
        <span className={cn(navButton, "w-9 sm:w-auto sm:pl-2 sm:pr-3 opacity-40")} aria-disabled>
          <ChevronLeft className="w-4 h-4" />
          <span className="hidden sm:inline">Prev</span>
        </span>
      )}
      <Link href={nextEpisode} className={cn(navButton, "w-9 sm:w-auto sm:pl-3 sm:pr-2 hover:bg-white/[0.12]")} aria-label="Next episode">
        <span className="hidden sm:inline">Next</span>
        <ChevronRight className="w-4 h-4" />
      </Link>
    </nav>
  )

  return (
    <WatchShell
      backHref={`/tv/${show.id}`}
      heading={show.name}
      subheading={`Season ${seasonNum} · Episode ${episodeNum}`}
      actions={episodeNav}
      player={{
        tmdbId: tvId,
        mediaType: "tv",
        season: seasonNum,
        episode: episodeNum,
        title: `${show.name} ${code}`,
        posterPath: show.poster_path,
      }}
    />
  )
}

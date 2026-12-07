"use client"

import { use } from "react"
import { useMovieDetails } from "@/hooks/useTMDB"
import { WatchShell } from "@/components/WatchShell"

function formatRuntime(minutes?: number) {
  if (!minutes) return null
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return h ? `${h}h ${m}m` : `${m}m`
}

export default function WatchMoviePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const movieId = Number(id)
  const { data: movie, isLoading } = useMovieDetails(movieId)

  if (isLoading) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black">
        <div className="w-10 h-10 rounded-full border-2 border-white/10 border-t-primary animate-spin" />
      </div>
    )
  }

  if (!movie) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-black">
        <p className="text-zinc-500">Movie not found</p>
      </div>
    )
  }

  const meta = [movie.release_date?.slice(0, 4), formatRuntime(movie.runtime)].filter(Boolean).join(" · ")

  return (
    <WatchShell
      backHref={`/movie/${movie.id}`}
      heading={movie.title}
      subheading={meta || undefined}
      player={{
        tmdbId: movie.id,
        mediaType: "movie",
        title: movie.title,
        posterPath: movie.poster_path,
      }}
    />
  )
}

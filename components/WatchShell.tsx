"use client"

import { useCallback, useState, type ComponentProps, type ReactNode } from "react"
import Link from "next/link"
import { ArrowLeft } from "lucide-react"
import { VideoPlayer } from "@/components/VideoPlayer"
import { ServerSelector } from "@/components/ServerSelector"
import { usePreferredSource } from "@/hooks/usePreferredSource"

type PlayerProps = Omit<ComponentProps<typeof VideoPlayer>, "source" | "fill" | "onSourceFallback">

interface WatchShellProps {
  backHref: string
  heading: string
  subheading?: ReactNode
  /** Extra controls in the top bar, e.g. episode navigation. */
  actions?: ReactNode
  player: PlayerProps
}

/**
 * Full-screen watch layout. The bar sits above the player rather than over it,
 * so it never covers the embedded player's own controls or progress bar.
 */
export function WatchShell({ backHref, heading, subheading, actions, player }: WatchShellProps) {
  const [source, setSource] = usePreferredSource()
  const [fallback, setFallback] = useState<{ from: string; to: string } | null>(null)

  const handleFallback = useCallback((to: string) => setFallback({ from: source, to }), [source])
  const playing = fallback && fallback.from === source ? fallback.to : undefined

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black">
      <header className="relative z-30 shrink-0 pt-[env(safe-area-inset-top)] bg-gradient-to-b from-zinc-950 to-black border-b border-white/[0.06]">
        <div className="flex items-center gap-2 sm:gap-3 h-14 short:h-11 pl-[max(0.5rem,env(safe-area-inset-left))] pr-[max(0.5rem,env(safe-area-inset-right))] sm:px-4">
          <Link
            href={backHref}
            aria-label="Back"
            className="shrink-0 flex items-center justify-center w-9 h-9 rounded-full text-zinc-300 hover:text-white hover:bg-white/10 transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>

          <div className="flex-1 min-w-0 leading-tight">
            <h1 className="text-sm sm:text-[15px] font-semibold text-white truncate">{heading}</h1>
            {subheading && <p className="text-[11px] sm:text-xs text-zinc-500 truncate short:hidden">{subheading}</p>}
          </div>

          {actions}

          <div className="shrink-0">
            <ServerSelector source={source} playing={playing} onChange={setSource} direction="down" align="end" />
          </div>
        </div>
      </header>

      <main className="relative flex-1 min-h-0">
        <VideoPlayer {...player} source={source} onSourceFallback={handleFallback} fill />
      </main>
    </div>
  )
}

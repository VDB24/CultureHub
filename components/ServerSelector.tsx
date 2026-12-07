"use client"

import { useEffect, useRef, useState } from "react"
import { getSources } from "@/lib/sources"
import { useSourceStatus, type SourceHealth } from "@/hooks/useSourceStatus"
import { Server, Check, Crown, ChevronDown, Sparkles, Globe, Wifi, WifiOff, RotateCw, History, Languages } from "lucide-react"
import { cn } from "@/lib/utils"

interface ServerSelectorProps {
  source: string
  onChange: (source: string) => void
  /** The server actually playing, when the player fell back from `source`. */
  playing?: string
  /** Which way the panel opens from the trigger. */
  direction?: "up" | "down"
  /** Panel alignment relative to the trigger. */
  align?: "center" | "end"
}

const FEATURE_ICONS: Record<string, React.ReactNode> = {
  "4K Ultra HD": <Sparkles className="w-3 h-3" />,
  "Live TV": <Globe className="w-3 h-3" />,
  "Live Sports": <Sparkles className="w-3 h-3" />,
  Anime: <Sparkles className="w-3 h-3" />,
  "Fast loading": <Wifi className="w-3 h-3" />,
  "Multi-audio": <Languages className="w-3 h-3" />,
  "Resume playback": <History className="w-3 h-3" />,
}

function StatusDot({ health, className }: { health: SourceHealth; className?: string }) {
  return (
    <span className={cn("relative inline-flex w-2 h-2", className)}>
      {health === "online" && (
        <span className="absolute inset-0 rounded-full bg-emerald-400/60 animate-ping [animation-duration:2.4s]" />
      )}
      <span
        className={cn(
          "relative inline-flex w-2 h-2 rounded-full",
          health === "online" && "bg-emerald-400",
          health === "offline" && "bg-red-400",
          health === "checking" && "bg-zinc-500 animate-pulse",
        )}
      />
    </span>
  )
}

function speedLabel(ms?: number) {
  if (ms == null) return null
  if (ms < 400) return "Fast"
  if (ms < 1200) return "Good"
  return "Slow"
}

export function ServerSelector({ source, onChange, playing, direction = "down", align = "end" }: ServerSelectorProps) {
  const sources = getSources()
  const [open, setOpen] = useState(false)
  const panelRef = useRef<HTMLDivElement>(null)
  const current = playing ?? source
  const active = sources.find((s) => s.id === current) || sources[0]
  const { statuses, healthOf, recheck } = useSourceStatus()
  const [rechecking, setRechecking] = useState(false)

  useEffect(() => {
    if (!open) return
    const onDocClick = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false)
    }
    // The player iframe swallows clicks, so close when the window loses focus to it.
    const onBlur = () => setOpen(false)
    document.addEventListener("mousedown", onDocClick)
    document.addEventListener("keydown", onKey)
    window.addEventListener("blur", onBlur)
    return () => {
      document.removeEventListener("mousedown", onDocClick)
      document.removeEventListener("keydown", onKey)
      window.removeEventListener("blur", onBlur)
    }
  }, [open])

  const handleSelect = (value: string) => {
    onChange(value)
    setOpen(false)
  }

  const handleRecheck = async () => {
    setRechecking(true)
    await recheck()
    setRechecking(false)
  }

  const onlineCount = sources.filter((s) => healthOf(s.id) === "online").length
  const checking = sources.some((s) => healthOf(s.id) === "checking")

  return (
    <div ref={panelRef} className="relative">
      {/* Trigger */}
      <button
        onClick={() => setOpen(!open)}
        className={cn(
          "flex items-center gap-2 h-9 pl-1.5 pr-2.5 rounded-full border transition-all duration-200 ease-apple",
          active?.premium
            ? "border-primary/40 bg-[#1a0505]/80 hover:border-primary/70"
            : "border-white/10 bg-white/[0.06] hover:bg-white/[0.1] hover:border-white/20",
          open && "border-white/25 bg-white/[0.1]",
        )}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Server: ${active?.name}`}
      >
        <span
          className={cn(
            "flex items-center justify-center w-6 h-6 rounded-full",
            active?.premium ? "bg-primary glow-primary-sm" : "bg-white/10",
          )}
        >
          {active?.premium ? (
            <Crown className="w-3.5 h-3.5 text-white" />
          ) : (
            <Server className="w-3.5 h-3.5 text-zinc-300" />
          )}
        </span>
        <span className="text-xs font-semibold text-white whitespace-nowrap">{active?.name}</span>
        <StatusDot health={healthOf(current)} />
        <ChevronDown
          className={cn("w-3.5 h-3.5 text-zinc-400 transition-transform duration-300", open && "rotate-180")}
        />
      </button>

      {/* Panel */}
      {open && (
        <div
          className={cn(
            "absolute z-50 w-[min(calc(100vw-1.5rem),380px)] animate-scale-in",
            direction === "down" ? "top-full mt-2" : "bottom-full mb-3",
            align === "end" ? "right-0" : "left-1/2 -translate-x-1/2",
            direction === "down"
              ? align === "end" ? "origin-top-right" : "origin-top"
              : "origin-bottom",
          )}
        >
          <div className="glass-deep rounded-2xl shadow-apple-card overflow-hidden">
            <div className="px-4 pt-3.5 pb-3 border-b border-white/[0.07] flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold text-white/50 tracking-[0.14em] uppercase">Choose a Server</p>
                <p className="text-xs text-zinc-500 mt-0.5">
                  {checking
                    ? "Checking which servers you can reach…"
                    : `${onlineCount} of ${sources.length} reachable from your connection`}
                </p>
              </div>
              <button
                onClick={handleRecheck}
                disabled={rechecking}
                className="shrink-0 flex items-center gap-1.5 h-7 px-2.5 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-[11px] font-medium text-zinc-300 transition-colors disabled:opacity-60"
              >
                <RotateCw className={cn("w-3 h-3", (rechecking || checking) && "animate-spin")} />
                Recheck
              </button>
            </div>

            <div className="p-2 space-y-1 max-h-[min(60vh,460px)] overflow-y-auto scrollbar-none" role="listbox">
              {sources.map((s) => {
                const isActive = current === s.id
                const health = healthOf(s.id)
                const speed = health === "online" ? speedLabel(statuses[s.id]?.ms) : null
                return (
                  <button
                    key={s.id}
                    role="option"
                    aria-selected={isActive}
                    onClick={() => handleSelect(s.id)}
                    className={cn(
                      "w-full text-left flex items-start gap-3 p-3 rounded-xl border transition-all duration-200 group",
                      isActive
                        ? "border-primary/50 bg-primary/[0.12]"
                        : "border-transparent hover:bg-white/[0.05] hover:border-white/10",
                      health === "offline" && !isActive && "opacity-60 hover:opacity-90",
                    )}
                  >
                    <span
                      className={cn(
                        "flex items-center justify-center w-9 h-9 rounded-xl mt-0.5 flex-shrink-0 transition-colors relative",
                        s.premium
                          ? "bg-primary/20 text-rose-300 border border-primary/30"
                          : "bg-white/[0.06] text-zinc-400 border border-white/10 group-hover:text-zinc-200",
                      )}
                    >
                      {s.premium ? <Crown className="w-4 h-4" /> : <Server className="w-4 h-4" />}
                      <span className="absolute -top-1 -right-1 flex items-center justify-center w-3.5 h-3.5 rounded-full bg-black">
                        <StatusDot health={health} />
                      </span>
                    </span>

                    <span className="flex-1 min-w-0">
                      <span className="flex items-center gap-1.5 flex-wrap">
                        <span className={cn("text-sm font-semibold mr-0.5", isActive ? "text-white" : "text-zinc-200")}>
                          {s.name}
                        </span>
                        {s.premium && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-primary text-white text-[10px] font-bold tracking-wide uppercase">
                            <Sparkles className="w-2.5 h-2.5" />
                            Premium
                          </span>
                        )}
                        {s.isNew && (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded-full bg-sky-500/20 text-sky-300 text-[10px] font-bold tracking-wide uppercase">
                            New
                          </span>
                        )}
                        {s.recommended && (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded-full bg-white/10 text-white/70 text-[10px] font-semibold tracking-wide uppercase">
                            Recommended
                          </span>
                        )}
                        {isActive && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-white text-black text-[10px] font-bold tracking-wide uppercase">
                            <Check className="w-2.5 h-2.5" />
                            Playing
                          </span>
                        )}
                        {health === "offline" && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-red-500/20 text-red-300 text-[10px] font-bold tracking-wide uppercase">
                            <WifiOff className="w-2.5 h-2.5" />
                            Unreachable
                          </span>
                        )}
                        {speed && (
                          <span className="ml-auto text-[10px] font-medium text-emerald-300/80 tabular-nums">
                            {speed}
                          </span>
                        )}
                      </span>
                      <span className="block text-xs text-zinc-500 mt-0.5">{s.description}</span>
                      {s.features && (
                        <span className="flex flex-wrap gap-1 mt-1.5">
                          {s.features.map((f) => (
                            <span
                              key={f}
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-white/[0.06] text-[10px] text-zinc-400"
                            >
                              {FEATURE_ICONS[f]}
                              {f}
                            </span>
                          ))}
                        </span>
                      )}
                    </span>
                  </button>
                )
              })}
            </div>

            <div className="px-4 py-2.5 border-t border-white/[0.07] bg-white/[0.02]">
              <p className="text-[11px] text-zinc-500 leading-relaxed">
                Video not starting or showing an error? Pick another server — each one pulls from a different
                library.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

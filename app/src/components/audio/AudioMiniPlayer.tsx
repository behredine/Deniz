// Persistent mini-player docked at the bottom of the app (spec §19).
// Accessible from anywhere in the application.

import { useAudio } from '../../stores/useAudio'
import { useApp } from '../../stores/useApp'
import { formatClock } from '../../lib/platform'
import { Button } from '../ui/button'
import { Pause, Play, SkipBack, SkipForward, Volume2 } from 'lucide-react'

export function AudioMiniPlayer() {
  const { queue, currentIndex, playing, currentTime, duration, toggle, next, prev, volume, setVolume } =
    useAudio()
  const setRoute = useApp((s) => s.setRoute)
  const current = queue[currentIndex]
  if (!current) return null

  const pct = duration > 0 ? (currentTime / duration) * 100 : 0

  return (
    <div className="pointer-events-auto absolute bottom-0 left-0 right-0 z-40 flex items-center gap-3 border-t border-slate-200/80 bg-white/95 px-4 py-2 shadow-lg backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
      <button onClick={() => setRoute({ name: 'audio' })} className="group flex min-w-0 items-center gap-2.5">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-gradient-to-br from-indigo-500 to-fuchsia-600 text-[10px] font-semibold text-white group-hover:opacity-90">
          ♫
        </div>
        <div className="min-w-0 text-left">
          <div className="truncate text-xs font-medium">{current.title}</div>
          <div className="truncate text-[10px] text-slate-400">{current.artist ?? 'Background audio'}</div>
        </div>
      </button>

      <div className="flex items-center gap-1">
        <Button variant="ghost" size="icon" onClick={prev} aria-label="Previous">
          <SkipBack size={14} />
        </Button>
        <Button
          variant={playing ? 'secondary' : 'primary'}
          size="icon"
          onClick={toggle}
          aria-label={playing ? 'Pause' : 'Play'}
        >
          {playing ? <Pause size={14} /> : <Play size={14} />}
        </Button>
        <Button variant="ghost" size="icon" onClick={next} aria-label="Next">
          <SkipForward size={14} />
        </Button>
      </div>

      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="font-mono text-[10px] text-slate-400">{formatClock(currentTime)}</span>
        <div
          className="group relative h-1 flex-1 cursor-pointer rounded-full bg-slate-200 dark:bg-slate-700"
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect()
            const t = ((e.clientX - rect.left) / rect.width) * duration
            useAudio.getState().seek(t)
          }}
        >
          <div className="h-full rounded-full bg-gradient-to-r from-sky-500 to-teal-500" style={{ width: `${pct}%` }} />
        </div>
        <span className="font-mono text-[10px] text-slate-400">{formatClock(duration || current.duration_s)}</span>
      </div>

      <div className="flex w-32 items-center gap-1.5">
        <Volume2 size={13} className="text-slate-400" />
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={volume}
          onChange={(e) => setVolume(parseFloat(e.target.value))}
          className="h-1 w-full accent-sky-500"
          aria-label="Volume"
        />
      </div>
    </div>
  )
}
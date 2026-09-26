// Audio page (spec §19): manage local tracks + playlists + player.

import { useEffect, useRef, useState } from 'react'
import { useAudio } from '../stores/useAudio'
import { Card, CardBody, CardHeader, CardTitle } from '../components/ui/card'
import { Button } from '../components/ui/button'
import { PageHeader } from '../components/layout/AppShell'
import { formatClock } from '../lib/platform'
import { clsx } from 'clsx'
import {
  Link as LinkIcon, ListMusic, Music2, Pause, Play, Plus, Shuffle, SkipBack, SkipForward, Trash2,
} from 'lucide-react'

export function AudioPage() {
  const { tracks, playlists, load } = useAudio()
  const player = useAudio()
  const currentId = player.queue[player.currentIndex]?.id
  const fileInput = useRef<HTMLInputElement>(null)
  const [urlInput, setUrlInput] = useState('')
  const [playlistName, setPlaylistName] = useState('')

  useEffect(() => {
    void load()
  }, [load])

  const onFiles = async (files: FileList | null) => {
    if (!files) return
    await player.addTracks(
      Array.from(files).map((f) => ({
        title: f.name.replace(/\.[^.]+$/, ''),
        artist: 'Local file',
        source: 'local',
        path_or_url: URL.createObjectURL(f),
        duration_s: 0,
        format: f.type || undefined,
      })),
    )
  }

  const addUrl = async () => {
    const url = urlInput.trim()
    if (!url) return
    const title = url.split('/').pop()?.split('#')[0] ?? 'Stream'
    await player.addTracks([
      { title, artist: 'URL', source: 'url', path_or_url: url, duration_s: 0, format: 'url' },
    ])
    setUrlInput('')
  }

  return (
    <div className="flex-1 overflow-y-auto">
      <PageHeader
        title="Audio"
        subtitle="Background audio while you study"
        actions={
          <>
            <input
              ref={fileInput}
              type="file"
              multiple
              accept="audio/*,.mp3,.wav,.m4a,.ogg,.flac"
              className="hidden"
              onChange={(e) => onFiles(e.target.files)}
            />
            <Button onClick={() => fileInput.current?.click()}>
              <Plus size={14} /> Add local files
            </Button>
          </>
        }
      />

      <div className="space-y-5 px-6 pb-12">
        <PlayerCard />

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Tracks</CardTitle>
            </CardHeader>
            <CardBody className="space-y-1">
              {tracks.length === 0 && (
                <p className="py-6 text-center text-sm text-slate-400">
                  No audio yet. Add local files, or paste an audio/YouTube URL below.
                </p>
              )}
              {tracks.map((t) => (
                <div
                  key={t.id}
                  className={clsx(
                    'group flex items-center gap-2 rounded-lg px-2 py-1.5',
                    currentId === t.id && 'bg-sky-500/10 text-sky-800 dark:text-sky-300',
                  )}
                >
                  <button
                    onClick={() => player.playTrack(t, tracks)}
                    className="flex h-7 w-7 items-center justify-center rounded-md bg-slate-100 text-slate-600 group-hover:bg-gradient-to-r group-hover:from-sky-600 group-hover:to-teal-600 group-hover:text-white dark:bg-slate-700 dark:text-slate-300"
                    aria-label={`Play ${t.title}`}
                  >
                    {currentId === t.id && player.playing ? <Pause size={12} /> : <Play size={12} />}
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[13px] font-medium">{t.title}</div>
                    <div className="truncate text-[11px] text-slate-400">
                      {t.artist} · {t.source === 'url' ? 'URL' : t.format ?? 'audio'}
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-slate-300 opacity-0 group-hover:opacity-100 hover:text-rose-500"
                    onClick={() => player.removeTrack(t.id)}
                  >
                    <Trash2 size={13} />
                  </Button>
                </div>
              ))}

              <div className="flex gap-2 pt-2">
                <input
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="Paste a URL (audio streams / YouTube — where permitted)"
                  className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-[12.5px] dark:border-slate-600 dark:bg-slate-800"
                  onKeyDown={(e) => e.key === 'Enter' && addUrl()}
                />
                <Button variant="secondary" onClick={addUrl} disabled={!urlInput.trim()}>
                  <LinkIcon size={13} /> Add
                </Button>
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Playlists</CardTitle>
            </CardHeader>
            <CardBody className="space-y-2">
              <div className="flex gap-2">
                <input
                  value={playlistName}
                  onChange={(e) => setPlaylistName(e.target.value)}
                  placeholder="New playlist name"
                  className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-[12.5px] dark:border-slate-600 dark:bg-slate-800"
                />
                <Button
                  variant="secondary"
                  disabled={!playlistName.trim() || tracks.length === 0}
                  onClick={() => {
                    if (!playlistName.trim()) return
                    void player.savePlaylist(playlistName.trim(), tracks.map((t) => t.id))
                    setPlaylistName('')
                  }}
                >
                  <ListMusic size={13} /> Save
                </Button>
              </div>
              {playlists.length === 0 && (
                <p className="py-4 text-center text-[12.5px] text-slate-400">
                  Create playlists from your tracks to keep your study flow consistent.
                </p>
              )}
              {playlists.map((p) => (
                <div key={p.id} className="flex items-center gap-2 rounded-lg border border-slate-100 px-3 py-2 dark:border-slate-700">
                  <Music2 size={13} className="text-sky-500" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[13px] font-medium">{p.name}</div>
                    <div className="text-[11px] text-slate-400">{p.tracks.length} tracks</div>
                  </div>
                  {p.tracks.length > 0 && (
                    <Button size="sm" variant="secondary" onClick={() => player.playTrack(p.tracks[0], p.tracks)}>
                      <Play size={12} /> Play
                    </Button>
                  )}
                </div>
              ))}
            </CardBody>
          </Card>
        </div>

        <p className="text-[11px] leading-relaxed text-slate-400">
          Deniz uses background audio only where technically and legally permitted. It never
          downloads protected content from third-party services.
        </p>
      </div>
    </div>
  )
}

function PlayerCard() {
  const player = useAudio()
  const queue = player.queue
  const current = queue[player.currentIndex]

  return (
    <Card>
      <CardBody className="flex items-center gap-4 py-4">
        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500 via-sky-600 to-teal-700 text-lg text-white shadow-sm shadow-sky-500/25">
          ♫
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold">{current?.title ?? 'Nothing playing'}</div>
          <div className="truncate text-[11px] text-slate-400">{current?.artist ?? 'Pick a track to begin'}</div>
          <div className="mt-2 flex max-w-md items-center gap-2">
            <span className="font-mono text-[10px] text-slate-400">{formatClock(player.currentTime)}</span>
            <div
              className="relative h-1 flex-1 cursor-pointer rounded-full bg-slate-200 dark:bg-slate-700"
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect()
                const t = ((e.clientX - rect.left) / rect.width) * (player.duration || current?.duration_s || 0)
                player.seek(t)
              }}
            >
              <div
                className="h-full rounded-full bg-gradient-to-r from-sky-500 to-teal-500"
                style={{ width: `${player.duration > 0 ? (player.currentTime / player.duration) * 100 : 0}%` }}
              />
            </div>
            <span className="font-mono text-[10px] text-slate-400">{formatClock(player.duration || current?.duration_s || 0)}</span>
          </div>
          <div className="mt-2 flex items-center gap-1.5">
            <Button variant="ghost" size="icon" onClick={() => useAudio.setState({ shuffle: !player.shuffle })} className={clsx(player.shuffle && 'text-sky-600 dark:text-sky-400')} title="Shuffle">
              <Shuffle size={13} />
            </Button>
            <Button variant="ghost" size="icon" onClick={player.prev} aria-label="Previous">
              <SkipBack size={14} />
            </Button>
            <Button variant="primary" size="icon" onClick={player.toggle} aria-label="Play/Pause">
              {player.playing ? <Pause size={14} /> : <Play size={14} />}
            </Button>
            <Button variant="ghost" size="icon" onClick={player.next} aria-label="Next">
              <SkipForward size={14} />
            </Button>
            <Badge tiny>Queue: {queue.length}</Badge>
          </div>
        </div>
      </CardBody>
    </Card>
  )
}

function Badge({ children, tiny }: { children: React.ReactNode; tiny?: boolean }) {
  return (
    <span className={clsx('rounded-full bg-slate-100 px-2 py-0.5 font-medium text-slate-500', tiny ? 'text-[10px]' : 'text-[11px]', 'dark:bg-slate-700 dark:text-slate-300')}>
      {children}
    </span>
  )
}
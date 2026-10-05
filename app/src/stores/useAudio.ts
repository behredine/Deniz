// Background audio player state (spec §19). Persistent mini-player,
// playlists, local files + URL streams where permitted.

import { create } from 'zustand'
import type { AudioTrack, Playlist } from '../types'
import { exec, queryAll } from '../lib/db'
import { trackAudioPlayed } from '../lib/telemetry'

interface AudioState {
  tracks: AudioTrack[]
  playlists: Playlist[]
  currentIndex: number
  playing: boolean
  currentTime: number
  duration: number
  volume: number
  shuffle: boolean
  repeat: 'off' | 'all' | 'one'
  queue: AudioTrack[]
  load: () => Promise<void>
  playTrack: (track: AudioTrack, queue?: AudioTrack[]) => void
  toggle: () => void
  next: () => void
  prev: () => void
  seek: (t: number) => void
  setVolume: (v: number) => void
  addTracks: (tracks: Omit<AudioTrack, 'id' | 'added_at'>[]) => Promise<void>
  removeTrack: (id: string) => Promise<void>
  savePlaylist: (name: string, trackIds: string[]) => Promise<void>
  dismiss: () => void
}

let audioEl: HTMLAudioElement | null = null

function getAudio(): HTMLAudioElement {
  if (!audioEl) {
    audioEl = new Audio()
    audioEl.preload = 'metadata'
  }
  return audioEl
}

export const useAudio = create<AudioState>((set, get) => ({
  tracks: [],
  playlists: [],
  currentIndex: -1,
  playing: false,
  currentTime: 0,
  duration: 0,
  volume: 0.8,
  shuffle: false,
  repeat: 'all',
  queue: [],

  load: async () => {
    const tracks = await queryAll<AudioTrack>('SELECT * FROM audio_tracks ORDER BY added_at DESC')
    const pls = await queryAll<{ id: string; name: string; created_at: string }>(
      'SELECT * FROM playlists ORDER BY created_at',
    )
    const playlists: Playlist[] = []
    for (const p of pls) {
      const pt = await queryAll<{ track_id: string }>(
        'SELECT track_id FROM playlist_tracks WHERE playlist_id = ?1 ORDER BY order_index',
        [p.id],
      )
      const list = pt
        .map((r) => tracks.find((t) => t.id === r.track_id))
        .filter((t): t is AudioTrack => !!t)
      playlists.push({ ...p, tracks: list })
    }
    set({ tracks, playlists })
  },

  playTrack: (track, queue) => {
    const q = queue ?? [track]
    const idx = q.findIndex((t) => t.id === track.id)
    const el = getAudio()
    el.src = track.path_or_url
    el.volume = get().volume
    el.ontimeupdate = () => set({ currentTime: el.currentTime })
    el.onloadedmetadata = () => set({ duration: el.duration || track.duration_s })
    el.onended = () => {
      const s = get()
      if (s.repeat === 'one') {
        el.currentTime = 0
        void el.play()
        return
      }
      s.next()
    }
    set({ queue: q, currentIndex: idx, playing: true, currentTime: 0 })
    trackAudioPlayed(track.source === 'local' ? 'focus' : 'ambient')
    void el.play().catch(() => set({ playing: false }))
  },

  toggle: () => {
    const el = getAudio()
    if (!el.src) return
    if (get().playing) {
      el.pause()
      set({ playing: false })
    } else {
      void el.play()
      set({ playing: true })
    }
  },

  next: () => {
    const { queue, currentIndex, shuffle } = get()
    if (!queue.length) return
    let nextIdx: number
    if (shuffle) nextIdx = Math.floor(Math.random() * queue.length)
    else nextIdx = (currentIndex + 1) % queue.length
    const track = queue[nextIdx]
    if (track) get().playTrack(track, queue)
  },

  prev: () => {
    const { queue, currentIndex } = get()
    if (!queue.length) return
    const prevIdx = (currentIndex - 1 + queue.length) % queue.length
    get().playTrack(queue[prevIdx], queue)
  },

  seek: (t) => {
    const el = getAudio()
    el.currentTime = t
    set({ currentTime: t })
  },

  setVolume: (v) => {
    const el = getAudio()
    el.volume = v
    set({ volume: v })
  },

  dismiss: () => {
    const el = audioEl
    if (el) {
      el.pause()
    }
    set({ playing: false, currentIndex: -1, queue: [] })
  },

  addTracks: async (incoming) => {
    for (const t of incoming) {
      await exec(
        'INSERT INTO audio_tracks (id, title, artist, source, path_or_url, duration_s, format, added_at) VALUES (?,?,?,?,?,?,?,?)',
        [crypto.randomUUID(), t.title, t.artist ?? null, t.source, t.path_or_url, t.duration_s ?? 0, t.format ?? null, new Date().toISOString()],
      )
    }
    await get().load()
  },

  removeTrack: async (id) => {
    await exec('DELETE FROM audio_tracks WHERE id = ?1', [id])
    await get().load()
  },

  savePlaylist: async (name, trackIds) => {
    const id = crypto.randomUUID()
    await exec('INSERT INTO playlists (id, name, created_at) VALUES (?,?,?)', [id, name, new Date().toISOString()])
    trackIds.forEach((tid, i) => {
      void exec('INSERT INTO playlist_tracks (playlist_id, track_id, order_index) VALUES (?,?,?)', [id, tid, i])
    })
    await get().load()
  },
}))

export { getAudio }
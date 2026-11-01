import { create } from 'zustand'
import { toast } from '../stores/useToast'

export type UpdateStatus =
  | 'idle'
  | 'checking'
  | 'available'
  | 'downloading'
  | 'up-to-date'
  | 'error'

interface UpdateInfo {
  version: string
  body?: string
  date?: string
}

interface UpdaterState {
  status: UpdateStatus
  updateInfo: UpdateInfo | null
  downloadProgress: number
  errorMessage: string | null
  lastChecked: number | null
  checkForUpdate: (options?: { silent?: boolean }) => Promise<void>
  downloadAndInstallUpdate: () => Promise<void>
  resetStatus: () => void
}

// Holds the active Tauri Update instance in module closure to avoid serialization issues
let currentUpdateInstance: any = null
let hasRunBackgroundCheck = false

export const useUpdaterStore = create<UpdaterState>((set) => ({
  status: 'idle',
  updateInfo: null,
  downloadProgress: 0,
  errorMessage: null,
  lastChecked: null,

  resetStatus: () => {
    set({ status: 'idle', errorMessage: null, downloadProgress: 0 })
  },

  checkForUpdate: async (options = {}) => {
    const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
    if (!isTauri) {
      if (!options.silent) {
        set({ status: 'up-to-date', lastChecked: Date.now() })
        toast.info('Up to Date', 'You are running the latest version of Deniz in browser mode.')
      }
      return
    }

    set({ status: 'checking', errorMessage: null })

    try {
      const { check } = await import('@tauri-apps/plugin-updater')
      const update = await check()

      set({ lastChecked: Date.now() })

      if (update) {
        // If the user is already on this version or higher, don't show prompt
        const localVersion = localStorage.getItem('deniz_app_version') || '1.0.5'
        if (localVersion === update.version) {
          currentUpdateInstance = null
          set({ status: 'up-to-date', updateInfo: null })
          if (!options.silent) {
            toast.info('Deniz is Up to Date', `You are running Deniz v${localVersion}.`)
          }
          return
        }

        currentUpdateInstance = update
        set({
          status: 'available',
          updateInfo: {
            version: update.version,
            body: update.body || undefined,
            date: update.date || undefined,
          },
        })

        toast.success(`Deniz v${update.version} Available`, 'A new update is ready for download.', {
          duration: 8000,
        })
      } else {
        currentUpdateInstance = null
        set({ status: 'up-to-date', updateInfo: null })
        if (!options.silent) {
          toast.info('Deniz is Up to Date', 'You are running the latest version of Deniz.')
        }
      }
    } catch (err: any) {
      const msg = err?.message || String(err)
      console.warn('[Updater] Check failed:', err)
      set({ status: 'error', errorMessage: msg })
      if (!options.silent) {
        toast.danger('Update Check Failed', 'Could not connect to update servers. Check your connection.')
      }
    }
  },

  downloadAndInstallUpdate: async () => {
    if (!currentUpdateInstance) {
      const msg = 'No update is loaded.'
      set({ status: 'error', errorMessage: msg })
      return
    }

    try {
      set({ status: 'downloading', downloadProgress: 0, errorMessage: null })
      let totalBytes = 0
      let downloadedBytes = 0

      await currentUpdateInstance.downloadAndInstall((event: any) => {
        if (event.event === 'Started') {
          totalBytes = event.data?.contentLength || 0
        } else if (event.event === 'Progress') {
          downloadedBytes += event.data?.chunkLength || 0
          if (totalBytes > 0) {
            const percent = Math.min(100, Math.round((downloadedBytes / totalBytes) * 100))
            set({ downloadProgress: percent })
          }
        } else if (event.event === 'Finished') {
          set({ downloadProgress: 100 })
        }
      })

      const installedVer = currentUpdateInstance.version || '1.0.5'
      localStorage.setItem('deniz_app_version', installedVer)
      currentUpdateInstance = null
      set({ status: 'up-to-date', downloadProgress: 100, updateInfo: null })

      toast.success(
        'Update Installed Successfully',
        `Deniz has been updated to v${installedVer}. Please restart the app to enjoy the new features.`,
        { duration: 10000 }
      )

      try {
        // @ts-ignore
        const processMod: any = await import(/* @vite-ignore */ '@tauri-apps/plugin-process')
        if (processMod && typeof processMod.relaunch === 'function') {
          await processMod.relaunch()
        }
      } catch {
        console.log('[Updater] Auto-relaunch not available, user can restart the app.')
      }
    } catch (err: any) {
      const msg = err?.message || String(err)
      console.error('[Updater] Download & Install failed:', err)
      set({ status: 'error', errorMessage: msg })
      toast.danger('Update Installation Failed', msg)
    }
  },
}))

export function initBackgroundUpdater() {
  if (hasRunBackgroundCheck) return
  hasRunBackgroundCheck = true

  // Delay background update check so app startup is completely instant
  setTimeout(() => {
    void useUpdaterStore.getState().checkForUpdate({ silent: true })
  }, 5000)
}

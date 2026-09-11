// Simple persistent KV cache (used for AI results, concept expansions).

const cacheNS = 'deniz-cache'

async function getAll(): Promise<Record<string, string>> {
  try {
    const s = localStorage.getItem(cacheNS)
    return s ? (JSON.parse(s) as Record<string, string>) : {}
  } catch {
    return {}
  }
}

async function setAll(m: Record<string, string>) {
  localStorage.setItem(cacheNS, JSON.stringify(m))
}

export const db = {
  cache: {
    async get<T>(key: string): Promise<T | null> {
      const m = await getAll()
      const v = m[key]
      if (v === undefined) return null
      try {
        return JSON.parse(v) as T
      } catch {
        return null
      }
    },
    async set(key: string, value: string): Promise<void> {
      const m = await getAll()
      // Cap entries to 2000, LRU-ish by replacing oldest.
      const keys = Object.keys(m)
      if (keys.length > 2000 && !m[key]) {
        const oldest = keys[0]
        delete m[oldest]
      }
      m[key] = value
      await setAll(m)
    },
    async del(key: string): Promise<void> {
      const m = await getAll()
      delete m[key]
      await setAll(m)
    },
    async stats(): Promise<{ entries: number }> {
      const m = await getAll()
      return { entries: Object.keys(m).length }
    },
  },
}
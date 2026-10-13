import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { defineConfig, type Plugin } from 'vite'

const SKIP_DIRS = new Set([
  'appdata',
  'node_modules',
  'target',
  'dist',
  'build',
  'vendor',
  'windows',
  'program files',
  'program files (x86)',
  'programdata',
  'system volume information',
  'library',
  'applications',
  'venv',
  'env',
  '__pycache__',
  'local settings',
  'application data',
  'saved games',
  'contacts',
  'searches',
  'links',
  'music',
  'pictures',
  'videos',
  '3d objects',
  'release_v1.0.0',
  'release_v1.0.1',
  'release_v1.0.2',
  'release_v1.0.3',
  'release_v1.0.4',
])

interface LocalPdfItem {
  path: string
  title: string
  file_size: number
  modified_ms: number
  folder: string
}

function scanComputerPdfs(): LocalPdfItem[] {
  const home = os.homedir()
  const seen = new Set<string>()
  const out: LocalPdfItem[] = []

  const walk = (dir: string, depth: number, maxDepth: number) => {
    if (depth > maxDepth || out.length >= 600) return
    let entries: fs.Dirent[]
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      if (out.length >= 600) break
      if (entry.isSymbolicLink()) continue
      const fullPath = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        const lower = entry.name.toLowerCase()
        if (lower.startsWith('.') || lower.startsWith('$') || lower.startsWith('_') || SKIP_DIRS.has(lower)) {
          continue
        }
        walk(fullPath, depth + 1, maxDepth)
      } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.pdf')) {
        const normalized = fullPath.replace(/\\/g, '/')
        const key = normalized.toLowerCase()
        if (seen.has(key)) continue
        try {
          const stat = fs.statSync(fullPath)
          if (stat.size < 100) continue
          seen.add(key)
          out.push({
            path: normalized,
            title: path.basename(entry.name, path.extname(entry.name)),
            file_size: stat.size,
            modified_ms: Math.floor(stat.mtimeMs || 0),
            folder: path.basename(path.dirname(fullPath)) || 'Computer',
          })
        } catch {
          /* ignore unreadable files */
        }
      }
    }
  }

  const priorityDirs = [
    path.join(home, 'Downloads'),
    path.join(home, 'Documents'),
    path.join(home, 'Desktop'),
    path.join(home, 'OneDrive', 'Documents'),
    path.join(home, 'OneDrive', 'Desktop'),
    path.join(home, 'OneDrive'),
  ]
  for (const d of priorityDirs) {
    if (fs.existsSync(d)) walk(d, 0, 5)
  }
  walk(home, 0, 4)

  out.sort((a, b) => b.modified_ms - a.modified_ms)
  return out
}

function localPdfDiscoveryPlugin(): Plugin {
  return {
    name: 'deniz-local-pdf-discovery',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (!req.url) return next()
        if (req.url.startsWith('/__deniz_local_pdfs')) {
          try {
            const pdfs = scanComputerPdfs()
            res.setHeader('Content-Type', 'application/json')
            res.end(JSON.stringify(pdfs))
          } catch (e) {
            res.statusCode = 500
            res.end(JSON.stringify({ error: String(e) }))
          }
          return
        }
        if (req.url.startsWith('/__deniz_local_file')) {
          try {
            const u = new URL(req.url, 'http://127.0.0.1')
            const filePath = u.searchParams.get('path')
            if (!filePath || !fs.existsSync(filePath)) {
              res.statusCode = 404
              res.end('Not found')
              return
            }
            const stat = fs.statSync(filePath)
            res.setHeader('Content-Type', 'application/pdf')
            res.setHeader('Content-Length', stat.size)
            fs.createReadStream(filePath).pipe(res)
          } catch {
            res.statusCode = 500
            res.end('Error reading file')
          }
          return
        }
        next()
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), localPdfDiscoveryPlugin()],
  clearScreen: false,
  server: {
    host: '127.0.0.1',
    port: 1420,
    strictPort: true,
    watch: {
      ignored: ['**/src-tauri/**'],
    },
  },
  build: {
    target: 'es2021',
  },
})
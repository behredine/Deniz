import { spawn } from 'node:child_process'
import { mkdtempSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const PORT = 9333
const FILE = 'file:///C:/Users/Behrudin/Desktop/Deniz/app/_selectiontestout/index.html'

function findChrome() {
  const candidates = [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  ]
  for (const c of candidates) {
    if (existsSync(c)) return c
  }
  throw new Error(`no chrome/edge found in:\n  ${candidates.join('\n  ')}`)
}

const chrome = findChrome()
const profile = mkdtempSync(join(tmpdir(), 'seltest-'))

const proc = spawn(chrome, [
  '--headless=new',
  '--disable-gpu',
  '--no-first-run',
  '--no-default-browser-check',
  `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${profile}`,
  'about:blank',
], { stdio: 'ignore' })

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function targets() {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/list`)
      const list = await res.json()
      const page = list.find((t) => t.type === 'page')
      if (page) return page
    } catch {}
    await sleep(500)
  }
  throw new Error('chrome did not start')
}

const page = await targets()
const ws = new WebSocket(page.webSocketDebuggerUrl)
let id = 0
const pending = new Map()
await new Promise((res, rej) => {
  const t = setTimeout(() => rej(new Error('ws timeout')), 15000)
  ws.addEventListener('open', () => { clearTimeout(t); res() }, { once: true })
})
ws.addEventListener('message', (e) => {
  let m
  try { m = JSON.parse(typeof e.data === 'string' ? e.data : String(e.data)) } catch { return }
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id) }
  if (m.method === 'Runtime.consoleAPICalled') {
    const args = (m.params.args || []).map((a) => a.value ?? a.description ?? '').join(' ')
    console.log(args)
  }
})
const send = (method, params) => new Promise((res) => {
  const i = ++id
  pending.set(i, res)
  ws.send(JSON.stringify({ id: i, method, params }))
})

await send('Runtime.enable', {})
await send('Page.enable', {})
await send('Page.navigate', { url: FILE })

let title = ''
for (let i = 0; i < 40; i++) {
  await sleep(500)
  const r = await send('Runtime.evaluate', { expression: 'document.title', returnByValue: true })
  title = r.result?.result?.value ?? ''
  if (title === 'SELTEST_OK' || title === 'SELTEST_FAIL') break
}

ws.close()
proc.kill()

if (title !== 'SELTEST_OK' && title !== 'SELTEST_FAIL') {
  console.error(`suite did not report a verdict (title="${title}")`)
  process.exit(1)
}
process.exit(title === 'SELTEST_OK' ? 0 : 1)
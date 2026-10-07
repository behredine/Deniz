import { collectSelectionText } from '../../components/reader/selection'

// Builds a reader-shaped DOM: a scroll container holding page slots, each with
// a canvas and a pdf.js text layer whose spans are absolutely positioned.
function buildReader(pages: Array<Array<{ text: string; top: number; left: number } | null>>): HTMLElement {
  document.body.innerHTML = ''
  const root = document.createElement('div')
  root.id = 'reader'
  pages.forEach((spans, pageIndex) => {
    const slot = document.createElement('div')
    slot.setAttribute('data-page', String(pageIndex + 1))
    slot.style.position = 'absolute'
    slot.style.top = `${pageIndex * 800}px`
    slot.style.height = '780px'
    slot.style.width = '600px'

    const holder = document.createElement('div')
    holder.style.position = 'relative'
    const layer = document.createElement('div')
    layer.className = 'pdf-text-layer'
    if (!spans) {
      // Blank page: pdf.js still emits an overlay box, just no text spans.
      layer.textContent = ''
    } else {
      for (const s of spans) {
        if (s === null) continue
        const span = document.createElement('span')
        span.textContent = s.text
        span.style.position = 'absolute'
        span.style.top = `${s.top}px`
        span.style.left = `${s.left}px`
        span.style.whiteSpace = 'pre'
        layer.appendChild(span)
      }
    }
    holder.appendChild(layer)
    slot.appendChild(holder)
    root.appendChild(slot)
  })
  document.body.appendChild(root)
  return root
}

function select(root: HTMLElement, selectors: string[]): Selection {
  const spans = selectors.map((s) => root.querySelector(s))
  if (spans.some((s) => !s)) throw new Error(`missing selector: ${selectors.join(', ')}`)
  const range = document.createRange()
  range.setStartBefore(spans[0])
  const last = spans[spans.length - 1] as Node
  range.setEndAfter(last)
  const sel = window.getSelection() as Selection
  sel.removeAllRanges()
  sel.addRange(range)
  return sel
}

const q = (page: number, index: number) => `[data-page="${page}"] .pdf-text-layer span:nth-of-type(${index})`

interface Case {
  name: string
  pages: Array<Array<{ text: string; top: number; left: number } | null>>
  /** CSS selectors, in selection order, that the drag covers. */
  select: string[]
  expect: string[]
  reject?: string[]
}

const CASES: Case[] = [
  {
    name: 'two spans on one line join with a space',
    pages: [[
      { text: 'Hello world', top: 10, left: 20 },
      { text: 'follows here', top: 10, left: 200 },
    ]],
    select: [q(1, 1), q(1, 2)],
    expect: ['Hello world', 'follows here'],
  },
  {
    name: 'spans on different rows break onto new lines',
    pages: [[
      { text: 'first row', top: 10, left: 20 },
      { text: 'second row', top: 40, left: 20 },
    ]],
    select: [q(1, 1), q(1, 2)],
    expect: ['first row', 'second row'],
  },
  {
    // The reported bug: the drag runs through a blank page. Its overlay must
    // contribute nothing, and unrelated page text must not be invented.
    name: 'blank page in the middle contributes nothing',
    pages: [
      [{ text: 'page one text', top: 10, left: 20 }],
      null,
      [{ text: 'page three text', top: 10, left: 20 }],
    ],
    select: [q(1, 1), q(3, 1)],
    expect: ['page one text', 'page three text'],
    reject: ['[page 2]'],
  },
  {
    name: 'crossing a real page boundary marks the page',
    pages: [
      [{ text: 'alpha', top: 10, left: 20 }],
      [{ text: 'beta', top: 10, left: 20 }],
    ],
    select: [q(1, 1), q(2, 1)],
    expect: ['alpha', 'beta', '[page 2]'],
  },
  {
    name: 'selection inside a blank page yields nothing',
    pages: [null],
    select: ['[data-page="1"] .pdf-text-layer'],
    expect: [],
  },
  {
    name: 'runs of whitespace are collapsed',
    pages: [[
      { text: 'word', top: 10, left: 20 },
      { text: '   spaced   ', top: 10, left: 120 },
    ]],
    select: [q(1, 1), q(1, 2)],
    expect: ['word'],
  },
  {
    name: 'selecting a whole blank page between text pages adds no junk',
    pages: [
      [{ text: 'before', top: 10, left: 20 }],
      null,
      null,
      [{ text: 'after', top: 10, left: 20 }],
    ],
    select: [q(1, 1), q(4, 1)],
    expect: ['before', 'after'],
    reject: ['[page 2]', '[page 3]'],
  },
]

interface Result {
  name: string
  actual: string
  failures: string[]
}

const results: Result[] = []

for (const c of CASES) {
  const failures: string[] = []
  let actual = ''
  try {
    const root = buildReader(c.pages)
    const sel = select(root, c.select)
    actual = collectSelectionText(sel, root)
    for (const needle of c.expect) {
      if (!actual.includes(needle)) failures.push(`missing ${JSON.stringify(needle)}`)
    }
    for (const needle of c.reject ?? []) {
      if (actual.includes(needle)) failures.push(`unexpected ${JSON.stringify(needle)}`)
    }
    if (/\n{3,}/.test(actual)) failures.push('excess blank lines')
    if (/[ \t]{2,}/.test(actual)) failures.push('uncollapsed whitespace')
  } catch (e) {
    failures.push(`threw: ${e instanceof Error ? e.message : String(e)}`)
  }
  results.push({ name: c.name, actual, failures })
}

let failed = 0
for (const r of results) {
  if (r.failures.length === 0) {
    console.log(`PASS  ${r.name}`)
  } else {
    failed++
    console.log(`FAIL  ${r.name}`)
    for (const f of r.failures) console.log(`      ${f}`)
    console.log(`      actual: ${JSON.stringify(r.actual)}`)
  }
}
console.log(`\n${results.length} cases, ${failed} failing`)
document.title = failed === 0 ? 'SELTEST_OK' : 'SELTEST_FAIL'
/**
 * Text-selection helpers for the PDF reader.
 *
 * pdf.js renders each page's text into an absolutely positioned overlay that
 * covers the whole page box. Because every page's overlay is a sibling in one
 * long scroll container, a normal drag that runs off the bottom of one page and
 * back onto another keeps selecting through the pages in between - including
 * blank ones, whose overlays still occupy a full page box. That is what made a
 * selection swallow unrelated text and whitespace.
 *
 * These helpers read the selection the way a document reader should: only spans
 * that pdf.js actually put text in, joined in visual order, with line breaks
 * between rows and a marker between pages.
 */

const TEXT_LAYER = '.pdf-text-layer'
const TEXT_SPAN = '.pdf-text-layer span'
const MARKER_CONTENT = '.markedContent'

interface SelectedSpan {
  text: string
  page: number
  top: number
  left: number
}

function pageOf(node: Node): number {
  const el = node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement
  const slot = el?.closest('[data-page]')
  const raw = slot?.getAttribute('data-page')
  const n = raw ? Number(raw) : NaN
  return Number.isFinite(n) && n > 0 ? n : 0
}

/**
 * Returns true when the node sits in pdf.js text rather than in the overlay's
 * own whitespace. pdf.js emits wrapper elements for marked content and empty
 * spans used only for positioning; neither is user-visible text.
 */
function isRealTextNode(node: Node): boolean {
  if (node.nodeType !== Node.TEXT_NODE) return false
  const parent = node.parentElement
  if (!parent) return false
  if (parent.closest(MARKER_CONTENT) && !parent.matches(TEXT_SPAN)) {
    // markedContent wrappers hold real spans as descendants; the wrapper's own
    // direct text nodes are layout padding, not content.
    return false
  }
  return !!parent.closest(TEXT_SPAN)
}

/**
 * Collects the selected text from a Selection, restricted to rendered text
 * layer spans and ordered the way the reader displays them.
 */
export function collectSelectionText(selection: Selection | null, root: HTMLElement | null): string {
  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return ''
  if (!root) return ''

  const spans = new Map<Element, SelectedSpan>()

  for (let i = 0; i < selection.rangeCount; i++) {
    const range = selection.getRangeAt(i)
    const walker = document.createTreeWalker(range.commonAncestorContainer, NodeFilter.SHOW_TEXT)
    let node = walker.nextNode() as Text | null
    while (node) {
      if (isRealTextNode(node) && range.intersectsNode(node)) {
        const el = node.parentElement
        if (el && root.contains(el)) {
          if (!spans.has(el)) {
            const rect = el.getBoundingClientRect()
            spans.set(el, {
              text: node.nodeValue ?? '',
              page: pageOf(node),
              top: rect.top,
              left: rect.left,
            })
          }
        }
      }
      node = walker.nextNode() as Text | null
    }
  }

  if (spans.size === 0) return ''

  const ordered = [...spans.values()].sort((a, b) => {
    if (a.page !== b.page) return a.page - b.page
    if (Math.abs(a.top - b.top) > 2) return a.top - b.top
    return a.left - b.left
  })

  const parts: string[] = []
  let prev: SelectedSpan | null = null
  for (const span of ordered) {
    if (prev) {
      if (span.page !== prev.page) parts.push(`\n[page ${span.page}]\n`)
      else if (Math.abs(span.top - prev.top) > 2) parts.push('\n')
      else parts.push(' ')
    }
    parts.push(span.text)
    prev = span
  }

  return parts
    .join('')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** True when the node is part of the document text rather than app chrome. */
export function isInsideDocumentText(node: Node | null, root: HTMLElement | null): boolean {
  if (!node || !root) return false
  const el = node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement
  if (!el) return false
  return !!el.closest(TEXT_LAYER) && root.contains(el)
}

/** True when the event target is reader chrome that should never start a selection. */
export function isChromeTarget(target: EventTarget | null): boolean {
  const el = target instanceof Element ? target : null
  if (!el) return false
  return !!el.closest('button, input, textarea, select, aside, nav, [role="dialog"], [role="toolbar"], a')
}

export const SELECTOR_TEXT_LAYER = TEXT_LAYER
export const SELECTOR_TEXT_SPAN = TEXT_SPAN
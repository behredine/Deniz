import React, { useState } from 'react'
import { Check, Copy } from 'lucide-react'
import clsx from 'clsx'
import { looksLikeMath, renderMathHtml, segmentBareLatex } from '../../lib/mathTex'

interface FormattedMessageProps {
  content: string
  className?: string
}

type InlineToken =
  | { type: 'text'; content: string }
  | { type: 'bold'; content: string }
  | { type: 'italic'; content: string }
  | { type: 'bolditalic'; content: string }
  | { type: 'code'; content: string }
  | { type: 'link'; text: string; url: string }
  | { type: 'math'; math: string; display?: boolean }

type BlockToken =
  | { type: 'heading'; level: number; text: string }
  | { type: 'paragraph'; text: string }
  | { type: 'ul'; items: string[] }
  | { type: 'ol'; items: { num: string; text: string }[] }
  | { type: 'blockquote'; text: string }
  | { type: 'codeblock'; lang: string; code: string }
  | { type: 'math'; math: string }
  | { type: 'hr' }

export const FormattedMessage: React.FC<FormattedMessageProps> = ({ content, className }) => {
  const blocks = React.useMemo(() => parseBlocks(content), [content])

  return (
    <div className={clsx('space-y-3 leading-relaxed text-slate-700 dark:text-slate-200 select-text', className)}>
      {blocks.map((block, idx) => (
        <BlockRenderer key={idx} block={block} />
      ))}
    </div>
  )
}

export function MathView({
  math,
  display = false,
  className,
}: {
  math: string
  display?: boolean
  className?: string
}) {
  const html = React.useMemo(() => renderMathHtml(math, display), [math, display])

  if (!html) {
    return (
      <span className="font-mono text-[11px] text-amber-600 dark:text-amber-400">
        {display ? `$$${math}$$` : `$${math}$`}
      </span>
    )
  }

  if (display) {
    return (
      <div
        className={clsx(
          'my-3 overflow-x-auto py-2.5 px-4 text-center rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-800/60 text-slate-900 dark:text-slate-100 shadow-2xs text-[13.5px] leading-normal',
          className,
        )}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    )
  }

  return (
    <span
      className={clsx('inline-block px-1 align-baseline text-slate-900 dark:text-slate-100', className)}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  )
}

function parseBlocksCore(markdown: string): BlockToken[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n')
  const blocks: BlockToken[] = []
  let inCodeBlock = false
  let codeLang = ''
  let codeLines: string[] = []
  let currentList: { type: 'ul'; items: string[] } | { type: 'ol'; items: { num: string; text: string }[] } | null = null

  function flushList() {
    if (currentList) {
      blocks.push(currentList)
      currentList = null
    }
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const trimmed = line.trim()

    // Fenced code blocks
    if (trimmed.startsWith('```')) {
      flushList()
      if (!inCodeBlock) {
        inCodeBlock = true
        codeLang = trimmed.slice(3).trim()
        codeLines = []
      } else {
        inCodeBlock = false
        const lowerLang = codeLang.toLowerCase()
        if (lowerLang === 'math' || lowerLang === 'latex') {
          blocks.push({ type: 'math', math: codeLines.join('\n').trim() })
        } else {
          blocks.push({ type: 'codeblock', lang: codeLang, code: codeLines.join('\n') })
        }
        codeLines = []
      }
      continue
    }

    if (inCodeBlock) {
      codeLines.push(line)
      continue
    }

    // Blank line
    if (!trimmed) {
      flushList()
      continue
    }

    // Horizontal Rule
    if (/^(\*{3,}|-{3,}|_{3,})$/.test(trimmed)) {
      flushList()
      blocks.push({ type: 'hr' })
      continue
    }

    // Headings: # Heading, ## Subheading, ### Section
    const headingMatch = trimmed.match(/^(#{1,6})\s+(.*)$/)
    if (headingMatch) {
      flushList()
      blocks.push({
        type: 'heading',
        level: headingMatch[1].length,
        text: headingMatch[2],
      })
      continue
    }

    // Blockquote: > text
    if (trimmed.startsWith('>')) {
      flushList()
      blocks.push({
        type: 'blockquote',
        text: trimmed.replace(/^>\s?/, ''),
      })
      continue
    }

    // Unordered list: *, -, +, or •
    const ulMatch = trimmed.match(/^[*•+-]\s+(.*)$/)
    if (ulMatch) {
      if (!currentList || currentList.type !== 'ul') {
        flushList()
        currentList = { type: 'ul', items: [] }
      }
      currentList.items.push(ulMatch[1])
      continue
    }

    // Ordered list: 1. or 1)
    const olMatch = trimmed.match(/^(\d+)[.)]\s+(.*)$/)
    if (olMatch) {
      if (!currentList || currentList.type !== 'ol') {
        flushList()
        currentList = { type: 'ol', items: [] }
      }
      currentList.items.push({ num: olMatch[1], text: olMatch[2] })
      continue
    }

    // Plain paragraph text
    flushList()
    blocks.push({ type: 'paragraph', text: trimmed })
  }

  flushList()
  return blocks
}

const DISPLAY_SLOT = (i: number) => `@@DENIZ_DISPLAY_${i}@@`

// Display math is lifted out before block parsing so a single tested code path
// owns every delimiter form, including a `$$` opener on its own line that is
// closed by `\end{aligned}$$` several lines later.
function parseBlocks(markdown: string): BlockToken[] {
  const displayMath: string[] = []
  const stripped = segmentBareLatex(markdown.replace(/\r\n/g, '\n'))
    .map((seg) => {
      if (seg.type === 'math') {
        // Display math becomes its own block; inline math is re-emitted as
        // $...$ so parseInline renders it once the blocks are split.
        if (seg.display) {
          displayMath.push(seg.value)
          return `\n\n${DISPLAY_SLOT(displayMath.length - 1)}\n\n`
        }
        return '$' + seg.value.trim() + '$'
      }
      return seg.value
    })
    .join('')

  const blocks = parseBlocksCore(stripped)
  const out: BlockToken[] = []
  for (const block of blocks) {
    if (block.type === 'paragraph' || block.type === 'blockquote') {
      const m = block.text.match(/^@@DENIZ_DISPLAY_(\d+)@@$/)
      if (m) {
        out.push({ type: 'math', math: displayMath[Number(m[1])] })
        continue
      }
    }
    out.push(block)
  }
  return out
}

function parseInline(text: string): InlineToken[] {
  const tokens: InlineToken[] = []
  // Math has already been resolved by parseBlocks: display math became its own
  // block and inline math survives here as $...$, \(...\) or \[...\]. Only
  // inline math and the usual emphasis/code/link tokens are matched now.
  const regex =
    /(\\\([\s\S]*?\\\)|\\\[[\s\S]*?\\\]|\$([^$\n]+?)\$|`[^`]+`|\*\*\*[^*\n]+?\*\*\*|___[^_\n]+?___|\*\*[^*\n]+?\*\*|__[^_\n]+?__|\*[^*\n]+?\*|_[^_\n]+?_|\[([^\]]+)\]\(([^)]+)\))/g

  let lastIdx = 0
  let match: RegExpExecArray | null
  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIdx) {
      tokens.push({ type: 'text', content: text.slice(lastIdx, match.index) })
    }
    const raw = match[0]

    if (raw.startsWith('\\(') && raw.endsWith('\\)')) {
      tokens.push({ type: 'math', math: raw.slice(2, -2), display: false })
    } else if (raw.startsWith('\\[') && raw.endsWith('\\]')) {
      tokens.push({ type: 'math', math: raw.slice(2, -2), display: true })
    } else if (raw.startsWith('$') && raw.endsWith('$') && raw.length >= 2) {
      const inner = raw.slice(1, -1).trim()
      if (looksLikeMath(inner)) {
        tokens.push({ type: 'math', math: inner, display: false })
      } else {
        tokens.push({ type: 'text', content: raw })
      }
    } else if (raw.startsWith('`') && raw.endsWith('`')) {
      tokens.push({ type: 'code', content: raw.slice(1, -1) })
    } else if ((raw.startsWith('***') && raw.endsWith('***')) || (raw.startsWith('___') && raw.endsWith('___'))) {
      tokens.push({ type: 'bolditalic', content: raw.slice(3, -3) })
    } else if ((raw.startsWith('**') && raw.endsWith('**')) || (raw.startsWith('__') && raw.endsWith('__'))) {
      tokens.push({ type: 'bold', content: raw.slice(2, -2) })
    } else if ((raw.startsWith('*') && raw.endsWith('*')) || (raw.startsWith('_') && raw.endsWith('_'))) {
      tokens.push({ type: 'italic', content: raw.slice(1, -1) })
    } else if (raw.startsWith('[') && raw.includes('](')) {
      const mid = raw.indexOf('](')
      tokens.push({ type: 'link', text: raw.slice(1, mid), url: raw.slice(mid + 2, -1) })
    }

    lastIdx = regex.lastIndex
  }

  if (lastIdx < text.length) {
    tokens.push({ type: 'text', content: text.slice(lastIdx) })
  }

  return tokens
}

function InlineRenderer({ text, depth = 0 }: { text: string; depth?: number }) {
  const tokens = React.useMemo(() => parseInline(text), [text])

  return (
    <>
      {tokens.map((token, i) => {
        switch (token.type) {
          case 'math':
            return <MathView key={i} math={token.math} display={token.display} />
          case 'bold':
            return (
              <strong key={i} className="font-semibold text-slate-900 dark:text-slate-100">
                {depth < 3 ? <InlineRenderer text={token.content} depth={depth + 1} /> : token.content}
              </strong>
            )
          case 'italic':
            return (
              <em key={i} className="italic text-slate-800 dark:text-slate-200">
                {depth < 3 ? <InlineRenderer text={token.content} depth={depth + 1} /> : token.content}
              </em>
            )
          case 'bolditalic':
            return (
              <strong key={i} className="font-semibold italic text-slate-900 dark:text-slate-100">
                {depth < 3 ? <InlineRenderer text={token.content} depth={depth + 1} /> : token.content}
              </strong>
            )
          case 'code':
            return (
              <code
                key={i}
                className="rounded bg-slate-200/80 px-1.5 py-0.5 font-mono text-[11px] font-medium text-teal-800 dark:bg-slate-700/70 dark:text-teal-300"
              >
                {token.content}
              </code>
            )
          case 'link':
            return (
              <a
                key={i}
                href={token.url}
                target="_blank"
                rel="noreferrer"
                className="text-teal-600 underline underline-offset-2 hover:text-teal-700 dark:text-teal-400 dark:hover:text-teal-300"
              >
                {depth < 3 ? <InlineRenderer text={token.text} depth={depth + 1} /> : token.text}
              </a>
            )
          case 'text':
          default:
            return <React.Fragment key={i}>{token.content}</React.Fragment>
        }
      })}
    </>
  )
}

function parseCalloutType(text: string): {
  type: 'definition' | 'theorem' | 'example' | 'intuition' | 'warning' | 'quiz' | 'takeaway' | 'default'
  title: string
  body: string
} {
  const lower = text.toLowerCase()
  if (lower.startsWith('**definition:**') || lower.startsWith('**key concept:**') || lower.startsWith('**concept:**')) {
    return {
      type: 'definition',
      title: 'KEY DEFINITION',
      body: text.replace(/^\*\*(definition|key concept|concept):\*\*\s*/i, ''),
    }
  }
  if (lower.startsWith('**theorem:**') || lower.startsWith('**principle:**') || lower.startsWith('**law:**') || lower.startsWith('**rule:**')) {
    return {
      type: 'theorem',
      title: 'CORE THEOREM & PRINCIPLE',
      body: text.replace(/^\*\*(theorem|principle|law|rule):\*\*\s*/i, ''),
    }
  }
  if (lower.startsWith('**worked example:**') || lower.startsWith('**example:**') || lower.startsWith('**derivation:**') || lower.startsWith('**walkthrough:**')) {
    return {
      type: 'example',
      title: 'WORKED DEMONSTRATION & EXAMPLE',
      body: text.replace(/^\*\*(worked example|example|derivation|walkthrough):\*\*\s*/i, ''),
    }
  }
  if (lower.startsWith('**intuition:**') || lower.startsWith('**mental model:**') || lower.startsWith('**analogy:**') || lower.startsWith('**insight:**')) {
    return {
      type: 'intuition',
      title: 'CONCEPTUAL INTUITION & MENTAL MODEL',
      body: text.replace(/^\*\*(intuition|mental model|analogy|insight):\*\*\s*/i, ''),
    }
  }
  if (
    lower.startsWith('**warning:**') ||
    lower.startsWith('**pitfall:**') ||
    lower.startsWith('**common mistake:**') ||
    lower.startsWith('**misconception:**') ||
    lower.startsWith('**caution:**')
  ) {
    return {
      type: 'warning',
      title: 'COMMON MISCONCEPTION / WATCH OUT',
      body: text.replace(/^\*\*(warning|pitfall|common mistake|misconception|caution):\*\*\s*/i, ''),
    }
  }
  if (
    lower.startsWith('**self-assessment:**') ||
    lower.startsWith('**review question:**') ||
    lower.startsWith('**review questions:**') ||
    lower.startsWith('**exercise:**') ||
    lower.startsWith('**practice:**') ||
    lower.startsWith('**check:**')
  ) {
    return {
      type: 'quiz',
      title: 'SELF-ASSESSMENT & ACTIVE RECALL',
      body: text.replace(/^\*\*(self-assessment|review questions?|exercise|practice|check):\*\*\s*/i, ''),
    }
  }
  if (lower.startsWith('**takeaway:**') || lower.startsWith('**key takeaway:**')) {
    return {
      type: 'takeaway',
      title: 'HIGH-YIELD TAKEAWAY',
      body: text.replace(/^\*\*(takeaway|key takeaway):\*\*\s*/i, ''),
    }
  }
  return {
    type: 'default',
    title: '',
    body: text,
  }
}

function BlockRenderer({ block }: { block: BlockToken }) {
  switch (block.type) {
    case 'heading': {
      if (block.level === 1) {
        return (
          <h1 className="mt-3 mb-1 text-[15px] font-bold tracking-tight text-slate-900 dark:text-slate-100">
            <InlineRenderer text={block.text} />
          </h1>
        )
      }
      if (block.level === 2) {
        return (
          <h2 className="mt-2.5 mb-1 text-[14px] font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            <InlineRenderer text={block.text} />
          </h2>
        )
      }
      return (
        <h3 className="mt-2 mb-0.5 text-[13px] font-semibold text-slate-800 dark:text-slate-100">
          <InlineRenderer text={block.text} />
        </h3>
      )
    }

    case 'paragraph':
      return (
        <p className="text-[13px] leading-relaxed text-slate-700 dark:text-slate-200">
          <InlineRenderer text={block.text} />
        </p>
      )

    case 'math':
      return <MathView math={block.math} display />

    case 'ul':
      return (
        <ul className="my-1.5 space-y-1.5 pl-0.5">
          {block.items.map((item, idx) => (
            <li key={idx} className="flex items-start gap-2 text-[13px] leading-relaxed text-slate-700 dark:text-slate-200">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-teal-500/80 dark:bg-teal-400" />
              <div className="flex-1">
                <InlineRenderer text={item} />
              </div>
            </li>
          ))}
        </ul>
      )

    case 'ol':
      return (
        <ol className="my-1.5 space-y-1.5 pl-0.5">
          {block.items.map((item, idx) => (
            <li key={idx} className="flex items-start gap-2 text-[13px] leading-relaxed text-slate-700 dark:text-slate-200">
              <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-teal-100 text-[10px] font-semibold text-teal-800 dark:bg-teal-950/60 dark:text-teal-300">
                {item.num}
              </span>
              <div className="flex-1">
                <InlineRenderer text={item.text} />
              </div>
            </li>
          ))}
        </ol>
      )

    case 'blockquote': {
      const callout = parseCalloutType(block.text)
      if (callout.type === 'default') {
        return (
          <blockquote className="my-2 rounded-r-lg border-l-2 border-teal-500/70 bg-teal-50/50 py-1.5 px-3 text-[12px] italic text-slate-700 dark:border-teal-400/80 dark:bg-teal-950/20 dark:text-slate-300">
            <InlineRenderer text={block.text} />
          </blockquote>
        )
      }

      const styles = {
        definition: {
          border: 'border-l-4 border-sky-500 bg-sky-50/70 dark:bg-sky-950/30 border-sky-200/60 dark:border-sky-800/40',
          header: 'text-sky-700 dark:text-sky-300',
          icon: '🎯',
        },
        theorem: {
          border: 'border-l-4 border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/30 border-indigo-200/60 dark:border-indigo-800/40',
          header: 'text-indigo-700 dark:text-indigo-300',
          icon: '📐',
        },
        example: {
          border: 'border-l-4 border-blue-500 bg-blue-50/70 dark:bg-blue-950/30 border-blue-200/60 dark:border-blue-800/40',
          header: 'text-blue-700 dark:text-blue-300',
          icon: '🧪',
        },
        intuition: {
          border: 'border-l-4 border-amber-500 bg-amber-50/70 dark:bg-amber-950/30 border-amber-200/60 dark:border-amber-800/40',
          header: 'text-amber-700 dark:text-amber-300',
          icon: '💡',
        },
        warning: {
          border: 'border-l-4 border-rose-500 bg-rose-50/70 dark:bg-rose-950/30 border-rose-200/60 dark:border-rose-800/40',
          header: 'text-rose-700 dark:text-rose-300',
          icon: '⚠️',
        },
        quiz: {
          border: 'border-l-4 border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200/60 dark:border-emerald-800/40',
          header: 'text-emerald-700 dark:text-emerald-300',
          icon: '❓',
        },
        takeaway: {
          border: 'border-l-4 border-teal-600 bg-teal-50/70 dark:bg-teal-950/30 border-teal-200/60 dark:border-teal-800/40',
          header: 'text-teal-700 dark:text-teal-300',
          icon: '⚡',
        },
      }[callout.type]

      return (
        <div className={clsx('my-2.5 rounded-lg border p-3 text-xs not-italic shadow-2xs', styles.border)}>
          <div className={clsx('mb-1 flex items-center gap-1.5 font-bold uppercase tracking-wider text-[9.5px]', styles.header)}>
            <span>{styles.icon}</span>
            <span>{callout.title}</span>
          </div>
          <div className="leading-relaxed text-slate-800 dark:text-slate-200 text-[12px]">
            <InlineRenderer text={callout.body} />
          </div>
        </div>
      )
    }

    case 'codeblock':
      return <CodeBlock lang={block.lang} code={block.code} />

    case 'hr':
      return <hr className="my-3 border-slate-200 dark:border-slate-750" />

    default:
      return null
  }
}

function CodeBlock({ lang, code }: { lang: string; code: string }) {
  const [copied, setCopied] = useState(false)

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // fallback
    }
  }

  return (
    <div className="my-2 overflow-hidden rounded-lg border border-slate-200 bg-slate-900 font-mono text-[11px] text-slate-100 shadow-sm dark:border-slate-700/60 dark:bg-slate-950">
      <div className="flex items-center justify-between border-b border-slate-800 bg-slate-800/60 px-3 py-1 text-[10px] text-slate-400">
        <span className="uppercase tracking-wider font-semibold">{lang || 'Code'}</span>
        <button
          onClick={handleCopy}
          className="flex items-center gap-1 rounded px-1.5 py-0.5 text-slate-400 transition-colors hover:bg-slate-700 hover:text-slate-100"
          title="Copy code"
        >
          {copied ? (
            <>
              <Check size={11} className="text-emerald-400" />
              <span className="text-emerald-400">Copied</span>
            </>
          ) : (
            <>
              <Copy size={11} />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto p-3 leading-relaxed">
        <code>{code}</code>
      </pre>
    </div>
  )
}

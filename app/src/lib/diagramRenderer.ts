// Publication-grade Ocean-Themed Vector Diagram Engine for Deniz Study Decks.
// Generates clean, crisp, self-contained SVG diagrams for presentation slides and PDF exports.
// Features:
// 1. High-fidelity rendering of Mermaid-style flowcharts (graph LR, graph TD, flowchart LR, flowchart TD).
// 2. Deniz Nautical Aesthetic: deep sea navy borders (#0284c7, #0c4a6e), luminous sea-ice gradients,
//    cyan arrow connectors, rounded modern badges, and high-contrast typography.
// 3. Zero external dependencies: 100% offline, lightning fast, immune to network resets,
//    and vectors remain razor-sharp at 300+ DPI in PDF and print.
// 4. Robust error recovery: graceful fallback to structured sequence cards if syntax is malformed.

export interface DiagramNode {
  id: string
  label: string
  shape: 'rect' | 'pill' | 'diamond' | 'circle' | 'subroutine'
  kind?: 'input' | 'process' | 'transform' | 'output' | 'highlight'
}

export interface DiagramEdge {
  from: string
  to: string
  label?: string
  style?: 'solid' | 'dashed'
}

export interface ParsedDiagram {
  direction: 'LR' | 'TD'
  nodes: DiagramNode[]
  edges: DiagramEdge[]
}

/**
 * Split a Mermaid edge endpoint list on `&` (the `A & B --> C` fan-out
 * shorthand), but only at the top level.
 *
 * A blind `split('&')` corrupts any label that legitimately contains an
 * ampersand: `Linear[Linear & Softmax]` used to become two bogus nodes with
 * the ids `LinearLinear` and `Softmax`, which then rendered as garbage boxes
 * and threw off the layout.
 */
function splitTopLevel(text: string): string[] {
  if (!text.includes('&')) return [text]
  const parts: string[] = []
  let depth = 0
  let current = ''
  for (const ch of text) {
    if (ch === '[' || ch === '(' || ch === '{') depth++
    else if (ch === ']' || ch === ')' || ch === '}') depth--
    if (ch === '&' && depth <= 0) {
      parts.push(current)
      current = ''
    } else {
      current += ch
    }
  }
  parts.push(current)
  // A split is only meaningful if every side is a usable node reference;
  // otherwise the `&` was part of a label after all.
  const usable = parts.every((p) => /^[a-zA-Z0-9_[\]{}()|"'\s-]+$/.test(p.trim()) && p.trim().length > 0)
  return usable ? parts.map((p) => p.trim()) : [text]
}

/**
 * Parses Mermaid flowchart syntax into structured nodes and edges.
 * Supports:
 *   graph LR / graph TD / flowchart LR / flowchart TD
 *   A[Label] (rectangle)
 *   B([Label]) (pill / stadium)
 *   C(Label) (rounded rect)
 *   D{Label} (diamond / decision)
 *   A --> B, A -->|text| B, A -- text --> B
 */
export function parseMermaidFlowchart(code?: string): ParsedDiagram | null {
  if (!code || !code.trim()) return null

  // Strip code block markers if present
  let clean = code.replace(/```mermaid/gi, '').replace(/```/g, '').trim()
  if (!clean) return null

  const lines = clean.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('%%'))
  if (lines.length === 0) return null

  let direction: 'LR' | 'TD' = 'LR'
  const firstLine = lines[0].toLowerCase()
  if (firstLine.includes('td') || firstLine.includes('tb')) {
    direction = 'TD'
  } else if (firstLine.includes('lr') || firstLine.includes('rl')) {
    direction = 'LR'
  }

  const nodesMap = new Map<string, DiagramNode>()
  const edges: DiagramEdge[] = []

  // Helper to extract or register a node
  const getOrCreateNode = (raw: string): string => {
    let s = raw.trim()
    if (!s) return ''

    // Strip leading or trailing pipes if edge delimiters bled into node string
    s = s.replace(/^\|+/, '').replace(/\|+$/, '').trim()
    if (!s) return ''

    // Clean surrounding quotes from labels
    const cleanLabel = (lbl: string, fallback: string) => {
      let l = lbl.trim().replace(/^["'](.*)["']$/, '$1').trim()
      return l || fallback
    }

    // Match id and label with various brackets
    // 1. Stadium/Pill: id([Label])
    let m = s.match(/^([a-zA-Z0-9_-]+)\(\[(.*?)\]\)$/)
    if (m) {
      const id = m[1]
      const label = cleanLabel(m[2], id)
      nodesMap.set(id, { id, label, shape: 'pill' })
      return id
    }

    // 2. Diamond: id{Label}
    m = s.match(/^([a-zA-Z0-9_-]+)\{(.*?)\}$/)
    if (m) {
      const id = m[1]
      const label = cleanLabel(m[2], id)
      nodesMap.set(id, { id, label, shape: 'diamond' })
      return id
    }

    // 3. Rounded Rect: id(Label)
    m = s.match(/^([a-zA-Z0-9_-]+)\((.*?)\)$/)
    if (m) {
      const id = m[1]
      const label = cleanLabel(m[2], id)
      nodesMap.set(id, { id, label, shape: 'pill' })
      return id
    }

    // 4. Rectangle: id[Label]
    m = s.match(/^([a-zA-Z0-9_-]+)\[(.*?)\]$/)
    if (m) {
      const id = m[1]
      const label = cleanLabel(m[2], id)
      nodesMap.set(id, { id, label, shape: 'rect' })
      return id
    }

    // 5. Database / Cylinder: id[(Label)]
    m = s.match(/^([a-zA-Z0-9_-]+)\[\((.*?)\)\]$/)
    if (m) {
      const id = m[1]
      const label = cleanLabel(m[2], id)
      nodesMap.set(id, { id, label, shape: 'rect' })
      return id
    }

    // 6. Subroutine: id[[Label]]
    m = s.match(/^([a-zA-Z0-9_-]+)\[\[(.*?)\]\]$/)
    if (m) {
      const id = m[1]
      const label = cleanLabel(m[2], id)
      nodesMap.set(id, { id, label, shape: 'rect' })
      return id
    }

    // 7. Plain ID without brackets
    const id = s.replace(/[^a-zA-Z0-9_-]/g, '')
    if (id && !nodesMap.has(id)) {
      nodesMap.set(id, { id, label: id, shape: 'rect' })
    }
    return id
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (i === 0 && (line.startsWith('graph') || line.startsWith('flowchart'))) {
      continue
    }

    // Skip subgraph declarations, directions, styles, or comments
    const lower = line.toLowerCase()
    if (
      lower.startsWith('subgraph') ||
      lower.startsWith('end') ||
      lower.startsWith('direction') ||
      lower.startsWith('style') ||
      lower.startsWith('class') ||
      lower.startsWith('%%')
    ) {
      continue
    }

    // Regex matching any arrow token with optional inline labels:
    // -->|label|, -.->|label|, ==>|label|
    // --|label|-->, -- label -->
    // -->, -.->, ==>, ---, --
    const arrowDelim = /\s*(-->\|.*?\||-\.->\|.*?\||==>\|.*?\||--\s*\|.*?\|\s*-->|--\s+.*?\s+-->|-->|-\.->|==>|---|--)\s*/g

    let arrowMatch: RegExpExecArray | null
    const arrowOccurrences: { index: number; length: number; raw: string }[] = []
    while ((arrowMatch = arrowDelim.exec(line)) !== null) {
      arrowOccurrences.push({
        index: arrowMatch.index,
        length: arrowMatch[0].length,
        raw: arrowMatch[1],
      })
    }

    if (arrowOccurrences.length > 0) {
      const segments: string[] = []
      let lastIndex = 0
      for (let j = 0; j < arrowOccurrences.length; j++) {
        const arr = arrowOccurrences[j]
        segments.push(line.substring(lastIndex, arr.index).trim())
        lastIndex = arr.index + arr.length
      }
      segments.push(line.substring(lastIndex).trim())

      for (let j = 0; j < arrowOccurrences.length; j++) {
        const leftPart = segments[j]
        const rightPart = segments[j + 1]
        const rawArrow = arrowOccurrences[j].raw

        let edgeLabel = ''
        const pipeMatch = rawArrow.match(/\|(.*?)\|/)
        if (pipeMatch) {
          edgeLabel = pipeMatch[1].trim()
        } else {
          const dashMatch = rawArrow.match(/--\s+(.*?)\s+-->/)
          if (dashMatch) edgeLabel = dashMatch[1].trim()
        }

        const leftItems = splitTopLevel(leftPart)
        const rightItems = splitTopLevel(rightPart)

        const fromIds = leftItems.map((item) => getOrCreateNode(item.trim())).filter(Boolean)
        const toIds = rightItems.map((item) => getOrCreateNode(item.trim())).filter(Boolean)

        fromIds.forEach((fId) => {
          toIds.forEach((tId) => {
            edges.push({
              from: fId,
              to: tId,
              label: edgeLabel || undefined,
              style: rawArrow.includes('-.') ? 'dashed' : 'solid',
            })
          })
        })
      }
    } else {
      // Just a standalone node definition: A[My Label]
      getOrCreateNode(line)
    }
  }

  const nodes = Array.from(nodesMap.values())
  if (nodes.length === 0) return null

  // Classify node roles (first is input, last is output, middle are process/transform)
  nodes.forEach((n, idx) => {
    if (idx === 0) n.kind = 'input'
    else if (idx === nodes.length - 1) n.kind = 'output'
    else if (n.shape === 'diamond') n.kind = 'highlight'
    else n.kind = 'process'
  })

  return { direction, nodes, edges }
}

/**
 * Computes SVG coordinates and renders an ocean-themed vector flowchart.
 */
export function renderDiagramSvg(
  codeOrParsed: string | ParsedDiagram,
  options: { width?: number; height?: number; maxHeight?: number; fit?: boolean } = {},
): string {
  let parsed: ParsedDiagram | null = null

  if (typeof codeOrParsed === 'string') {
    // If it's already an SVG string, return directly
    if (codeOrParsed.trim().startsWith('<svg')) {
      return codeOrParsed
    }
    parsed = parseMermaidFlowchart(codeOrParsed)
  } else {
    parsed = codeOrParsed
  }

  if (!parsed || parsed.nodes.length === 0) {
    return `<div class="nb-diagram-empty" style="color: #64748b; font-size: 11px; text-align: center; padding: 24px; font-weight: 500; display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100%; min-height: 140px;">
      <span style="font-size: 20px; margin-bottom: 6px;">📐</span>
      <span>Architectural Flowchart Preview</span>
    </div>`
  }

  const maxHeight = options.maxHeight ?? 340
  // `fit` makes the diagram scale with its container instead of a fixed pixel
  // cap, so a card that is short or tall always gets a fully visible diagram.
  // It relies on the caller making the container `position: relative`, which
  // gives the SVG a definite box to fill (percentage heights do not resolve
  // against a flex item's indefinite cross size). Print/PDF output leaves this
  // off and passes an explicit maxHeight, because a page has fixed geometry.
  const svgStyle = options.fit
    ? 'position: absolute; inset: 0; width: 100%; height: 100%; max-width: 100%; max-height: 100%; display: block;'
    : `max-height: ${maxHeight}px; max-width: 100%; width: 100%; height: auto; display: block; margin: auto;`
  const { direction, nodes, edges } = parsed

  // Compute levels/ranks for nodes using edge dependencies
  const inDegree = new Map<string, number>()
  const adj = new Map<string, string[]>()
  nodes.forEach((n) => {
    inDegree.set(n.id, 0)
    adj.set(n.id, [])
  })

  edges.forEach((e) => {
    if (adj.has(e.from)) adj.get(e.from)!.push(e.to)
    if (inDegree.has(e.to)) inDegree.set(e.to, (inDegree.get(e.to) || 0) + 1)
  })

  const ranks = new Map<string, number>()
  nodes.forEach((n, idx) => ranks.set(n.id, idx)) // fallback rank by declaration

  // Simple rank calculation
  nodes.forEach((n) => {
    if (inDegree.get(n.id) === 0) ranks.set(n.id, 0)
  })
  edges.forEach((e) => {
    const rFrom = ranks.get(e.from) || 0
    const rTo = ranks.get(e.to) || 0
    if (rTo <= rFrom) {
      ranks.set(e.to, rFrom + 1)
    }
  })

  const maxRank = Math.max(...Array.from(ranks.values()), 0)
  const rankGroups: DiagramNode[][] = Array.from({ length: maxRank + 1 }, () => [])
  nodes.forEach((n) => {
    const r = ranks.get(n.id) || 0
    rankGroups[r].push(n)
  })

  // Dimensions & Layout constants
  let nodeWidth = 142
  let nodeHeight = 52
  const isLR = direction === 'LR'

  // Canvas bounds calculation
  let svgW = 460
  let svgH = 240

  if (isLR && !options.fit) {
    const numCols = rankGroups.length
    const maxNodesInCol = Math.max(...rankGroups.map((g) => g.length), 1)

    // Dynamically adjust spacing and widths if columns are numerous to avoid extreme aspect ratio
    const colSpacing = numCols > 4 ? 40 : (numCols === 4 ? 50 : 64)
    if (numCols > 4) nodeWidth = 126

    svgW = Math.max(numCols * nodeWidth + (numCols - 1) * colSpacing + 48, 380)
    svgH = Math.max(maxNodesInCol * nodeHeight + (maxNodesInCol - 1) * 28 + 48, 220)

    const coords = new Map<string, { x: number; y: number }>()

    rankGroups.forEach((group, colIdx) => {
      const colX = 24 + colIdx * (nodeWidth + colSpacing)
      const totalColHeight = group.length * nodeHeight + (group.length - 1) * 28
      const startY = (svgH - totalColHeight) / 2

      group.forEach((node, rowIdx) => {
        const nodeY = startY + rowIdx * (nodeHeight + 28)
        coords.set(node.id, { x: colX, y: nodeY })
      })
    })

    return buildSvgXml(parsed, coords, svgW, svgH, nodeWidth, nodeHeight, maxHeight, svgStyle)
  } else {
    // Top-to-Bottom
    const MAX_FIT_NODES = 7
    let rows = rankGroups
    if (options.fit && rankGroups.length >= 4) {
      const flat = rankGroups.flat()
      const kept = flat.slice(0, MAX_FIT_NODES)
      rows = kept.map((n) => [n])
    }

    const numRows = rows.length
    const maxNodesInRow = Math.max(...rows.map((g) => g.length), 1)
    const tight = !!options.fit
    const colSpacing = tight ? 14 : maxNodesInRow > 2 ? 24 : 36
    const rowSpacing = tight ? 14 : numRows > 4 ? 38 : 46
    const padX = tight ? 18 : 56
    const padY = tight ? 16 : 56

    nodeHeight = tight ? 40 : nodeHeight
    nodeWidth = tight ? 168 : maxNodesInRow === 1 ? 160 : nodeWidth

    svgW = Math.max(maxNodesInRow * nodeWidth + (maxNodesInRow - 1) * colSpacing + padX, tight ? 150 : 380)
    svgH = Math.max(numRows * nodeHeight + (numRows - 1) * rowSpacing + padY, tight ? 120 : 240)

    const coords = new Map<string, { x: number; y: number }>()

    rows.forEach((group, rowIdx) => {
      const rowY = padY / 2 + rowIdx * (nodeHeight + rowSpacing)
      const totalRowWidth = group.length * nodeWidth + (group.length - 1) * colSpacing
      const startX = (svgW - totalRowWidth) / 2

      group.forEach((node, colIdx) => {
        const nodeX = startX + colIdx * (nodeWidth + colSpacing)
        coords.set(node.id, { x: nodeX, y: rowY })
      })
    })

    return buildSvgXml(parsed, coords, svgW, svgH, nodeWidth, nodeHeight, maxHeight, svgStyle)
  }
}

function buildSvgXml(
  parsed: ParsedDiagram,
  coords: Map<string, { x: number; y: number }>,
  svgW: number,
  svgH: number,
  nodeWidth: number,
  nodeHeight: number,
  maxHeight: number = 340,
  svgStyle?: string,
): string {
  const isLR = parsed.direction === 'LR'

  // Render Edges (Arrows)
  let edgesSvg = ''
  parsed.edges.forEach((edge) => {
    const c1 = coords.get(edge.from)
    const c2 = coords.get(edge.to)
    if (!c1 || !c2) return

    let startX = 0, startY = 0, endX = 0, endY = 0
    if (isLR) {
      startX = c1.x + nodeWidth
      startY = c1.y + nodeHeight / 2
      endX = c2.x
      endY = c2.y + nodeHeight / 2
    } else {
      startX = c1.x + nodeWidth / 2
      startY = c1.y + nodeHeight
      endX = c2.x + nodeWidth / 2
      endY = c2.y
    }

    // Bezier control points for smooth aesthetic curves
    const midX = (startX + endX) / 2
    const midY = (startY + endY) / 2
    const pathD = isLR
      ? `M ${startX} ${startY} C ${midX} ${startY}, ${midX} ${endY}, ${endX} ${endY}`
      : `M ${startX} ${startY} C ${startX} ${midY}, ${endX} ${midY}, ${endX} ${endY}`

    const strokeDash = edge.style === 'dashed' ? 'stroke-dasharray="4,3"' : ''

    edgesSvg += `
      <g class="nb-edge">
        <path d="${pathD}" fill="none" stroke="#0284c7" stroke-width="2" stroke-linecap="round" marker-end="url(#deniz-arrow)" ${strokeDash} opacity="0.88" />
        ${
          edge.label
            ? `<rect x="${midX - (edge.label.length * 4 + 8)}" y="${midY - 9}" width="${edge.label.length * 8 + 16}" height="18" rx="4" fill="#ffffff" stroke="#bae6fd" stroke-width="1" />
               <text x="${midX}" y="${midY + 4}" font-size="10" font-weight="600" fill="#0369a1" text-anchor="middle" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif">${escapeHtml(edge.label)}</text>`
            : ''
        }
      </g>
    `
  })

  // Render Nodes
  let nodesSvg = ''
  parsed.nodes.forEach((node) => {
    const c = coords.get(node.id)
    if (!c) return

    const { x, y } = c
    let fill = 'url(#node-bg-default)'
    let stroke = '#0284c7'
    let strokeWidth = '1.75'
    let textFill = '#0a2540'
    let badgeText = ''
    let badgeFill = '#e0f2fe'
    let badgeColor = '#0369a1'

    if (node.kind === 'input') {
      fill = 'url(#node-bg-input)'
      stroke = '#0284c7'
      strokeWidth = '2'
      badgeText = 'INPUT'
      badgeFill = '#dbeafe'
      badgeColor = '#1d4ed8'
    } else if (node.kind === 'output') {
      fill = 'url(#node-bg-output)'
      stroke = '#059669'
      strokeWidth = '2'
      badgeText = 'OUTPUT'
      badgeFill = '#d1fae5'
      badgeColor = '#047857'
    } else if (node.kind === 'highlight' || node.shape === 'diamond') {
      fill = 'url(#node-bg-highlight)'
      stroke = '#d97706'
      strokeWidth = '2'
      badgeText = 'DECISION'
      badgeFill = '#fef3c7'
      badgeColor = '#b45309'
    }

    const rx = node.shape === 'pill' ? '22' : '9'

    // Compact nodes (small card) drop the role badge and centre the label, so
    // the text still fits inside the shorter box.
    const compact = nodeHeight < 52
    const labelChars = compact ? 20 : 16
    const lineDy = compact ? 12 : 13
    const labelLines = wrapText(node.label, labelChars)
    if (compact) badgeText = ''
    const textStartY = badgeText
      ? y + 33 - (labelLines.length - 1) * 6
      : compact
        ? y + nodeHeight / 2 - ((labelLines.length - 1) * lineDy) / 2 + 4
        : y + nodeHeight / 2 + 4 - (labelLines.length - 1) * 6

    let textTspans = ''
    labelLines.forEach((line, idx) => {
      textTspans += `<tspan x="${x + nodeWidth / 2}" dy="${idx === 0 ? 0 : lineDy}">${escapeHtml(line)}</tspan>`
    })

    nodesSvg += `
      <g class="nb-node" id="node-${node.id}">
        <!-- Node Surface Card -->
        <rect x="${x}" y="${y}" width="${nodeWidth}" height="${nodeHeight}" rx="${rx}" fill="${fill}" stroke="${stroke}" stroke-width="${strokeWidth}" filter="url(#node-shadow)" />
        
        <!-- Subtle Top Edge Light Accent -->
        <line x1="${x + 8}" y1="${y + 1}" x2="${x + nodeWidth - 8}" y2="${y + 1}" stroke="#ffffff" stroke-width="1.2" stroke-linecap="round" opacity="0.6" />

        ${
          badgeText
            ? `<!-- Mini Role Badge -->
               <rect x="${x + (nodeWidth - 52) / 2}" y="${y + 5}" width="52" height="12" rx="3" fill="${badgeFill}" />
               <text x="${x + nodeWidth / 2}" y="${y + 14}" font-size="7.5" font-weight="800" letter-spacing="0.08em" fill="${badgeColor}" text-anchor="middle" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif">${badgeText}</text>`
            : ''
        }

        <!-- Node Typography Label -->
        <text x="${x + nodeWidth / 2}" y="${textStartY}" font-size="11.5" font-weight="700" fill="${textFill}" text-anchor="middle" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif">
          ${textTspans}
        </text>
      </g>
    `
  })

  return `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${svgW} ${svgH}" preserveAspectRatio="xMidYMid meet" class="deniz-vector-diagram" style="${svgStyle ?? `max-height: ${maxHeight}px; max-width: 100%; width: 100%; height: auto; display: block; margin: auto;`}">
      <defs>
        <!-- Arrowhead Marker -->
        <marker id="deniz-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#0284c7" />
        </marker>

        <!-- Drop Shadow -->
        <filter id="node-shadow" x="-5%" y="-10%" width="110%" height="130%" filterUnits="userSpaceOnUse">
          <feDropShadow dx="0" dy="2" stdDeviation="2.5" flood-color="#0284c7" flood-opacity="0.09" />
        </filter>

        <!-- Gradients -->
        <linearGradient id="node-bg-default" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#ffffff" />
          <stop offset="100%" stop-color="#f0f9ff" />
        </linearGradient>

        <linearGradient id="node-bg-input" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#ffffff" />
          <stop offset="100%" stop-color="#eff6ff" />
        </linearGradient>

        <linearGradient id="node-bg-output" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#ffffff" />
          <stop offset="100%" stop-color="#f0fdf4" />
        </linearGradient>

        <linearGradient id="node-bg-highlight" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#ffffff" />
          <stop offset="100%" stop-color="#fffbeb" />
        </linearGradient>
      </defs>

      <!-- Background Canvas Grid Accent -->
      <rect width="100%" height="100%" fill="#f8fcff" rx="10" stroke="#e0f2fe" stroke-width="1" />
      <pattern id="deniz-dots" x="0" y="0" width="16" height="16" patternUnits="userSpaceOnUse">
        <circle cx="2" cy="2" r="0.75" fill="#bae6fd" opacity="0.55" />
      </pattern>
      <rect width="100%" height="100%" fill="url(#deniz-dots)" rx="10" />

      <!-- Rendered Links & Nodes -->
      ${edgesSvg}
      ${nodesSvg}
    </svg>
  `
}

/**
 * Returns a canonical, publication-grade Mermaid flowchart for known academic concepts.
 * Used when notes represent standard architectures but lack an explicit user diagram.
 */
export function getCanonicalDiagramForTopic(title?: string, content?: string): string | null {
  const text = `${title || ''} ${content || ''}`.toLowerCase()

  // 1. Recurrent Bottleneck / RNN vs Transformer
  if (
    text.includes('recurrent bottleneck') ||
    (text.includes('recurrent') && text.includes('bottleneck')) ||
    (text.includes('rnn') && (text.includes('parallel') || text.includes('sequential') || text.includes('h_t')))
  ) {
    return `graph TD
  Seq[Input Sequence: x₁ .. xₙ] --> Rec[RNN Chain: hₜ = f(hₜ₋₁, xₜ)]
  Rec -->|O(n) Sequential Chain| Block[GPU Idle: Parallelization Blocked]
  Block -->|Eliminated by Self-Attention| Trans[Transformer: Direct Pairwise Attention]
  Trans --> Out[Full Parallel Matrix Training: O(1)]`
  }

  // 2. Scaled Dot-Product Attention
  if (
    text.includes('scaled dot-product') ||
    text.includes('dot-product attention') ||
    (text.includes('attention') && text.includes('softmax') && text.includes('sqrt'))
  ) {
    return `graph TD
  Q[Queries Q] & K[Keys K] --> MatMul1[MatMul: Q × Kᵀ]
  MatMul1 --> Scale[Scale: 1/√dₖ]
  Scale --> Mask[Mask Optional]
  Mask --> Softmax[Softmax Probs]
  Softmax & V[Values V] --> MatMul2[MatMul: Probs × V]
  MatMul2 --> Out[Attention Output]`
  }

  // 3. Multi-Head Attention
  if (
    text.includes('multi-head') ||
    text.includes('multihead') ||
    (text.includes('attention') && text.includes('subspace'))
  ) {
    return `graph TD
  Q[Queries Q] --> WQ[Linear Wᵢᵠ]
  K[Keys K] --> WK[Linear Wᵢᴷ]
  V[Values V] --> WV[Linear Wᵢⱽ]
  WQ & WK & WV --> Heads[h × Scaled Heads]
  Heads --> Concat[Concat: head₁..headₕ]
  Concat --> WO[Linear Wᴼ]
  WO --> Out[Multi-Head Output]`
  }

  // 4. Sub-layer Architecture & Stability / Residual Connection / LayerNorm
  if (
    text.includes('sub-layer') ||
    text.includes('sublayer') ||
    text.includes('residual') ||
    (text.includes('layernorm') && text.includes('stability'))
  ) {
    return `graph TD
  In[Sub-layer Input x] --> Split{Residual Split}
  Split --> Sub[Sub-layer: MHA / FFN]
  Split -->|Residual Highway| Add[Add: x + Sublayer(x)]
  Sub --> Add
  Add --> Norm[Layer Normalization]
  Norm --> Out[Stable Layer Output]`
  }

  // 5. Feed-Forward Networks (FFN)
  if (text.includes('feed-forward') || text.includes('ffn') || text.includes('position-wise')) {
    return `graph TD
  In[Position Vector x] --> L1[Linear: xW₁ + b₁]
  L1 --> Act[ReLU / GELU]
  Act --> L2[Linear: ·W₂ + b₂]
  L2 --> Out[FFN Output]`
  }

  // 6. Encoder-Decoder / Overall Transformer Architecture
  if (
    (text.includes('encoder') && text.includes('decoder')) ||
    text.includes('transformer architecture')
  ) {
    return `graph TD
  EncIn[Input Embeddings] --> EncStack[N × Encoder Layers]
  EncStack --> CrossAttn[Multi-Head Cross-Attention]
  DecIn[Target Embeddings] --> DecStack[N × Masked Decoder Layers]
  DecStack --> CrossAttn
  CrossAttn --> Linear[Linear & Softmax]
  Linear --> Out[Output Probabilities]`
  }

  // 7. Gradient Descent / Backpropagation
  if (text.includes('gradient') && (text.includes('backprop') || text.includes('descent') || text.includes('flow'))) {
    return `graph TD
  Forward[Forward Loss L] --> Grad[Compute ∇W L]
  Grad --> Highway[Residual Highway]
  Highway --> Update[W ← W - η∇L]
  Update --> Out[Stable Weights]`
  }

  // 8. Convolutional Neural Networks (CNN)
  if (text.includes('convolution') || text.includes('cnn') || text.includes('feature map') || text.includes('pooling')) {
    return `graph TD
  Input[Image Input] --> Conv[Conv2D + Kernel]
  Conv --> Act[ReLU Activation]
  Act --> Pool[MaxPool Downsample]
  Pool --> FC[Dense Layers]
  FC --> Class[Classification Softmax]`
  }

  // 9. LSTM / Gated Recurrence
  if (text.includes('lstm') || text.includes('cell state') || text.includes('forget gate') || text.includes('gru')) {
    return `graph TD
  Inputs[Input xₜ & hₜ₋₁] --> Forget[Forget Gate fₜ]
  Inputs --> Candidate[Input Gate iₜ & c̃ₜ]
  Forget & Candidate --> CellState[Update Cell State Cₜ]
  CellState --> OutGate[Output Gate oₜ]
  OutGate --> Hidden[Next State hₜ]`
  }

  // 10. Diffusion & Generative Models
  if (text.includes('diffusion') || text.includes('denoising') || text.includes('score-based') || text.includes('generative model')) {
    return `graph TD
  Data[Clean Data x₀] -->|Forward Noising| Noise[Latent Noise xₜ]
  Noise --> Denoiser[UNet / Denoiser ϵθ]
  Denoiser --> Predict[Predict Added Noise]
  Predict -->|Reverse Step| Recon[Generated Sample x̂₀]`
  }

  // 11. Binary Search & Divide and Conquer
  if (text.includes('binary search') || text.includes('divide and conquer') || text.includes('logarithmic time')) {
    return `graph TD
  Range[Search Range: Low..High] --> Mid[Compute Midpoint]
  Mid --> Compare{Target vs Mid?}
  Compare -->|Target < Mid| Left[Search Left Half: Low..Mid-1]
  Compare -->|Target > Mid| Right[Search Right Half: Mid+1..High]
  Compare -->|Target == Mid| Match[Element Found O(log N)]`
  }

  // 12. Dynamic Programming (Memoization vs Tabulation)
  if (text.includes('dynamic programming') || text.includes('memoization') || text.includes('subproblem') || text.includes('optimal substructure')) {
    return `graph TD
  Problem[Original Problem State] --> Check{In Memo Cache?}
  Check -->|Hit| Return[Return Cached Value O(1)]
  Check -->|Miss| Split[Decompose to Subproblems]
  Split --> Solve[Solve Recursive Base Cases]
  Solve --> Store[Store Result in Table]
  Store --> Sol[Optimal Global Solution]`
  }

  // 13. Client-Server & Distributed Caching Architecture
  if (text.includes('client-server') || text.includes('microservice') || text.includes('load balancer') || text.includes('caching layer') || text.includes('api gateway')) {
    return `graph TD
  Client[Client / Mobile App] --> Gateway[API Gateway & Auth]
  Gateway --> LB[Load Balancer]
  LB --> Services[Application Microservices]
  Services --> Cache[(Redis Cache Layer)]
  Services --> DB[(Persistent Database)]`
  }

  // 14. Bayes' Theorem & Probabilistic Inference
  if (text.includes('bayes') || text.includes('prior probability') || text.includes('posterior') || text.includes('likelihood')) {
    return `graph TD
  Prior[Prior Belief P(A)] --> Evidence[Observed Evidence B]
  Evidence --> Likelihood[Likelihood P(B|A)]
  Likelihood --> Update[Normalize with P(B)]
  Update --> Posterior[Updated Posterior P(A|B)]`
  }

  // 15. The Habit Loop (Cognitive Science & Personal Development)
  if (text.includes('habit loop') || text.includes('atomic habit') || (text.includes('cue') && text.includes('craving') && text.includes('reward'))) {
    return `graph TD
  Cue[1. Cue: Environmental Trigger] --> Craving[2. Craving: Motivational Drive]
  Craving --> Response[3. Response: Executed Action]
  Response --> Reward[4. Reward: Satisfying Feedback]
  Reward --> Cue`
  }

  // 16. The Eisenhower Decision Matrix (Strategy & Productivity)
  if (text.includes('eisenhower') || text.includes('priority matrix') || (text.includes('urgent') && text.includes('important'))) {
    return `graph TD
  Task[Incoming Commitment] --> Assess{Urgent & Important?}
  Assess -->|Urgent & Important| Do[1. Do Immediately: Crises]
  Assess -->|Not Urgent & Important| Schedule[2. Decide & Schedule: Deep Work]
  Assess -->|Urgent & Not Important| Delegate[3. Delegate: Distractions]
  Assess -->|Neither| Eliminate[4. Drop & Eliminate: Time Wasters]`
  }

  // 17. First Principles Thinking (Mental Models)
  if (text.includes('first principle') || text.includes('mental model') || text.includes('reasoning from first principles')) {
    return `graph TD
  Problem[Complex Problem or Claim] --> Deconstruct[Deconstruct into Assumptions]
  Deconstruct --> Question[Challenge Assumptions via Socratic Doubt]
  Question --> Truths[Isolate Foundational Realities]
  Truths --> Synthesize[Rebuild Novel Solution from Ground Truth]`
  }

  // 18. Database Query Optimization & Execution Pipeline
  if (text.includes('query optimization') || text.includes('execution plan') || text.includes('relational database') || text.includes('query engine')) {
    return `graph TD
  SQL[Declarative SQL Query] --> Parse[Parser & AST Generator]
  Parse --> Opt[Cost-Based Query Optimizer]
  Opt --> Plan[Optimal Physical Plan]
  Plan --> Exec[Execution Engine & Storage]`
  }

  // 19. MapReduce / Distributed Data Processing
  if (text.includes('mapreduce') || text.includes('distributed processing') || (text.includes('shuffle') && text.includes('reduce'))) {
    return `graph TD
  Input[Distributed Raw Data] --> Map[Map Tasks: Key-Value Extraction]
  Map --> Shuffle[Shuffle & Partition Network]
  Shuffle --> Reduce[Reduce Tasks: Aggregation]
  Reduce --> Out[Consolidated Storage]`
  }

  // 20. Reinforcement Learning Loop (MDP)
  if (text.includes('reinforcement learning') || text.includes('markov decision') || (text.includes('agent') && text.includes('environment') && text.includes('reward'))) {
    return `graph TD
  Agent[Learning Agent: Policy π] -->|Action Aₜ| Env[Environment Dynamics]
  Env -->|State Sₜ₊₁ & Reward Rₜ₊₁| Agent
  Agent -->|Temporal Difference / Bellman| Update[Policy & Value Update]`
  }

  // 21. CAP Theorem & Distributed Systems
  if (text.includes('cap theorem') || text.includes('eventual consistency') || (text.includes('partition tolerance') && text.includes('availability'))) {
    return `graph TD
  Net[Network Partition Active P] --> Choice{Architectural Trade-Off}
  Choice -->|CP System: Paxos / Raft| CP[Consistency Guarantees: Reject Incomplete Writes]
  Choice -->|AP System: Dynamo / Cassandra| AP[Availability Guarantees: Eventual Reconciliation]`
  }

  // 22. Operating System Virtual Memory & Paging
  if (text.includes('virtual memory') || text.includes('page table') || text.includes('tlb') || text.includes('paging')) {
    return `graph TD
  VA[Virtual Address Request] --> TLB{TLB Cache Hit?}
  TLB -->|Hit: O(1)| Fast[Physical Address Translation]
  TLB -->|Miss| Walk[Page Table Walk & Fault Handler]
  Walk --> RAM[Physical RAM Frame Loaded]
  RAM --> Fast`
  }

  // 23. Cognitive Spaced Repetition & Synaptic Consolidation
  if (text.includes('spaced repetition') || text.includes('active retrieval') || text.includes('forgetting curve') || text.includes('retention')) {
    return `graph TD
  Learn[1. Initial Encoding & Study] --> Rest[2. Forgetting Interval Gap]
  Rest --> Recall[3. High-Effort Active Retrieval]
  Recall --> Consolidate[4. Long-Term Synaptic Consolidation]`
  }

  return null
}

/**
 * Guarantees a publication-grade Mermaid flowchart for ANY topic or section.
 * If no hand-authored or canonical diagram matches, it intelligently synthesizes
 * an informative 3-to-4 stage conceptual flowchart from the section's content and title.
 */
export function autoSynthesizeDiagram(title: string, content?: string, takeaway?: string): string {
  // 1. Try canonical domain diagrams first
  const canonical = getCanonicalDiagramForTopic(title, content)
  if (canonical) return canonical

  const cleanLabel = (s: string) => s.replace(/[[\](){}"';]/g, '').trim()
  const cleanTitle = cleanLabel(title || 'Core Concept')
  const text = (content || '').trim()

  // 2. Extract explicit sequence steps from content (e.g. "1. ...", "Step 1: ...", "- ...")
  const stepMatches: string[] = []
  const lines = text.split('\n')

  for (const line of lines) {
    const trimmed = line.trim()
    const numMatch = trimmed.match(
      /^(?:(?:\d+\.|\*|-)\s*(?:\*\*)?(?:step\s*\d+:?\s*)?([^\n:.]+?)(?:\*\*)?(?::|\.|\s*—|\s*–)\s*(.+)|(?:\d+\.|\*|-)\s*\*\*([^\n*]+?)\*\*)$/i,
    )
    if (numMatch) {
      const stepName = cleanLabel(numMatch[1] || numMatch[3] || '')
      if (stepName && stepName.length >= 3 && stepName.length <= 35 && !stepMatches.includes(stepName)) {
        stepMatches.push(stepName)
      }
    }
  }

  if (stepMatches.length >= 3) {
    const s1 = stepMatches[0]
    const s2 = stepMatches[1]
    const s3 = stepMatches[2]
    const s4 = stepMatches[3]
    if (s4) {
      return `graph TD\n  A[1. ${s1}] --> B[2. ${s2}]\n  B --> C[3. ${s3}]\n  C --> D[4. ${s4}]`
    }
    return `graph TD\n  A[1. ${s1}] --> B[2. ${s2}]\n  B --> C[3. ${s3}]`
  }

  // 3. Extract bold key phrases
  const boldMatches = Array.from(text.matchAll(/\*\*([A-Za-z0-9\s-_/]{3,30})\*\*/g))
    .map((m) => cleanLabel(m[1]))
    .filter((phrase) => {
      const pLow = phrase.toLowerCase()
      return (
        !pLow.startsWith('definition') &&
        !pLow.startsWith('theorem') &&
        !pLow.startsWith('principle') &&
        !pLow.startsWith('warning') &&
        !pLow.startsWith('intuition') &&
        !pLow.startsWith('example') &&
        !pLow.startsWith('self-assessment') &&
        !pLow.startsWith('takeaway') &&
        !pLow.startsWith('key takeaway')
      )
    })

  const uniqueBolds = Array.from(new Set(boldMatches))
  if (uniqueBolds.length >= 3) {
    return `graph TD\n  A[${uniqueBolds[0]}] --> B[${uniqueBolds[1]}]\n  B --> C[${uniqueBolds[2]}]`
  }

  // 4. Smart Domain / Concept Progression Synthesis
  const titleWords = cleanTitle.split(/\s+/).slice(0, 4).join(' ')
  const cleanTakeaway = cleanLabel((takeaway || 'Target Insight').split(/[.,;]/)[0]).slice(0, 30)

  // Portrait (TD) on purpose: the slide's diagram card is taller than it is
  // wide, so a left-to-right chain would render as a thin band and leave the
  // card looking empty.
  return `graph TD\n  In[Prerequisites & Context] --> Proc[${titleWords || 'Core Mechanism'}]\n  Proc --> Eval[Analysis & Constraints]\n  Eval --> Out[${cleanTakeaway || 'Target Insight'}]`
}

function wrapText(text: string, maxLen: number): string[] {
  if (text.length <= maxLen) return [text]
  const words = text.split(/\s+/)
  const lines: string[] = []
  let cur = ''

  words.forEach((w) => {
    if ((cur + ' ' + w).trim().length <= maxLen) {
      cur = (cur + ' ' + w).trim()
    } else {
      if (cur) lines.push(cur)
      cur = w
    }
  })
  if (cur) lines.push(cur)
  return lines.slice(0, 3) // up to 3 lines
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
}

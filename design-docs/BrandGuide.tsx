import { useState } from 'react'
import { BrandIcon, type BrandIconVariant } from '../components/ui/BrandIcon'
import { PageHeader } from '../components/layout/AppShell'
import { Button } from '../components/ui/button'
import { Card, CardBody, CardHeader, CardTitle } from '../components/ui/card'
import { Badge } from '../components/ui/badge'
import { toast } from '../stores/useToast'
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  ShieldAlert,
  Sparkles,
} from 'lucide-react'

export function BrandGuidePage() {
  const [selectedSize, setSelectedSize] = useState<number>(128)
  const [selectedVariant, setSelectedVariant] = useState<BrandIconVariant>('standalone')
  const [copiedColor, setCopiedColor] = useState<string | null>(null)

  const copyToClipboard = (text: string, label: string) => {
    void navigator.clipboard.writeText(text)
    setCopiedColor(text)
    toast.success('Copied to Clipboard', `${label}: ${text}`)
    setTimeout(() => setCopiedColor(null), 2000)
  }

  return (
    <div className="flex-1 overflow-y-auto">
      <PageHeader
        title="Brand Identity System"
        subtitle="Visual language, geometry, color ramps, and icon specifications for Deniz"
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                window.open('/src/assets/brand/icon-preview-sheet.html', '_blank')
              }}
            >
              <ExternalLink size={13} />
              Open Preview Sheet
            </Button>
            <Button
              size="sm"
              onClick={() => {
                toast.success('Brand Assets Ready', 'All vector and raster icons are located in src/assets/brand/')
              }}
            >
              <Download size={13} /> Export Assets
            </Button>
          </div>
        }
      />

      <div className="max-w-6xl px-6 pb-20 space-y-10">
        {/* Hero Concept Card */}
        <Card className="overflow-hidden border-emerald-500/20 bg-gradient-to-br from-emerald-500/5 via-transparent to-slate-500/5 dark:border-emerald-500/20">
          <CardBody className="p-8">
            <div className="flex flex-col md:flex-row items-center gap-8">
              <div className="relative shrink-0 flex items-center justify-center p-6 rounded-3xl bg-white shadow-xl dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
                <BrandIcon variant="standalone" size={160} />
              </div>
              <div className="flex-1 text-center md:text-left space-y-3">
                <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                  <Sparkles size={13} /> Unified Identity
                </div>
                <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  Knowledge + Technology
                </h2>
                <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300 max-w-2xl">
                  The Deniz symbol is a single integrated object: an open book on the left merged with a microchip on the right.
                  The chip encloses a bold geometric letter <strong>D</strong>. It represents the seamless union of classical deep study and contemporary intelligent computing.
                </p>
                <div className="flex flex-wrap items-center justify-center md:justify-start gap-4 pt-2 text-xs text-slate-500 dark:text-slate-400">
                  <span><strong>Clear Space:</strong> Pin height (80px on 1024 grid)</span>
                  <span>•</span>
                  <span><strong>Minimum Size:</strong> 16 × 16 px</span>
                  <span>•</span>
                  <span><strong>Grid:</strong> 1024 × 1024 Snap Grid</span>
                </div>
              </div>
            </div>
          </CardBody>
        </Card>

        {/* Section 1: Icon Deliverables & Optical Variants */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                1. Icon Deliverables & Optical Variants
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Engineered for maximum legibility from high-DPI displays down to 16px title bar icons.
              </p>
            </div>
            {/* Resolution Selector */}
            <div className="flex items-center gap-1 rounded-lg border border-slate-200 p-1 bg-white dark:border-slate-800 dark:bg-slate-900">
              {[32, 64, 128, 192].map((sz) => (
                <button
                  key={sz}
                  onClick={() => setSelectedSize(sz)}
                  className={`px-2.5 py-1 text-xs rounded-md transition-colors ${
                    selectedSize === sz
                      ? 'bg-emerald-500 text-white font-semibold shadow-xs'
                      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
                  }`}
                >
                  {sz}px
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            {/* Standalone Variant */}
            <Card
              className={`cursor-pointer transition-all ${
                selectedVariant === 'standalone' ? 'ring-2 ring-emerald-500' : 'hover:border-slate-300'
              }`}
              onClick={() => setSelectedVariant('standalone')}
            >
              <CardBody className="p-6 flex flex-col items-center text-center space-y-4">
                <div className="flex h-44 w-full items-center justify-center rounded-xl bg-slate-100/60 dark:bg-slate-800/40 border border-slate-200/50 dark:border-slate-800">
                  <BrandIcon variant="standalone" size={selectedSize > 128 ? 128 : selectedSize} />
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Standalone Symbol</h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    VS Code style, 90% canvas fill, soft bottom contact shadow, 128px–1024px.
                  </p>
                </div>
                <Badge tone="green">Hero Asset</Badge>
              </CardBody>
            </Card>

            {/* macOS Tile Variant */}
            <Card
              className={`cursor-pointer transition-all ${
                selectedVariant === 'tile' ? 'ring-2 ring-emerald-500' : 'hover:border-slate-300'
              }`}
              onClick={() => setSelectedVariant('tile')}
            >
              <CardBody className="p-6 flex flex-col items-center text-center space-y-4">
                <div className="flex h-44 w-full items-center justify-center rounded-xl bg-slate-100/60 dark:bg-slate-800/40 border border-slate-200/50 dark:border-slate-800">
                  <BrandIcon variant="tile" size={selectedSize > 128 ? 128 : selectedSize} />
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">macOS Squircle Tile</h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Continuous corner radius, 2px top rim highlight, 1.5px border, Dock shadow.
                  </p>
                </div>
                <Badge tone="indigo">Dock & Launcher</Badge>
              </CardBody>
            </Card>

            {/* Small Flat Variant */}
            <Card
              className={`cursor-pointer transition-all ${
                selectedVariant === 'small' ? 'ring-2 ring-emerald-500' : 'hover:border-slate-300'
              }`}
              onClick={() => setSelectedVariant('small')}
            >
              <CardBody className="p-6 flex flex-col items-center text-center space-y-4">
                <div className="flex h-44 w-full items-center justify-center rounded-xl bg-slate-100/60 dark:bg-slate-800/40 border border-slate-200/50 dark:border-slate-800">
                  <BrandIcon variant="small" size={selectedSize > 64 ? 64 : selectedSize} />
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Small Pixel-Aligned</h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    16px to 32px. No gradients, enlarged D cutout, thick strokes, pixel grid aligned.
                  </p>
                </div>
                <Badge tone="amber">Window Titlebar</Badge>
              </CardBody>
            </Card>

            {/* Monochrome Silhouette */}
            <Card
              className={`cursor-pointer transition-all ${
                selectedVariant === 'monochrome' ? 'ring-2 ring-emerald-500' : 'hover:border-slate-300'
              }`}
              onClick={() => setSelectedVariant('monochrome')}
            >
              <CardBody className="p-6 flex flex-col items-center text-center space-y-4">
                <div className="flex h-44 w-full items-center justify-center rounded-xl bg-slate-100/60 dark:bg-slate-800/40 border border-slate-200/50 dark:border-slate-800 text-slate-800 dark:text-slate-100">
                  <BrandIcon variant="monochrome" size={selectedSize > 64 ? 64 : selectedSize} />
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Monochrome Glyph</h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Single color silhouette for system tray, status bar, and stamped prints.
                  </p>
                </div>
                <Badge tone="neutral">Menu Bar & Tray</Badge>
              </CardBody>
            </Card>
          </div>
        </section>

        {/* Section 2: Color Palette Ramps & WCAG Verification */}
        <section className="space-y-4">
          <div>
            <h3 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              2. Color Palette Ramps & WCAG Accessibility
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Strictly disciplined color tokens: green is reserved for primary focus & actions, slate for structure.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Brand Green Accent Ramp */}
            <Card>
              <CardHeader>
                <CardTitle>Brand Green Accent (Derived from Book Front & D)</CardTitle>
              </CardHeader>
              <CardBody className="space-y-2">
                {[
                  { name: 'Mint Light (Letter D Top)', hex: '#D1FAE5', desc: 'Inner letter gradient start' },
                  { name: 'Book Front Top', hex: '#4ADE80', desc: 'Gradient top / highlight' },
                  { name: 'Brand Core Accent', hex: '#22C55E', desc: 'Focus rings & active badges' },
                  { name: 'Book Front Bottom', hex: '#16A34A', desc: 'Primary action button base (WCAG 4.7:1)' },
                  { name: 'Page Curl Wedge Top', hex: '#15803D', desc: 'Button bottom edge & active state' },
                  { name: 'Page Curl Wedge Dark', hex: '#14532D', desc: 'Deep shadow anchor' },
                ].map((color) => (
                  <div
                    key={color.hex}
                    onClick={() => copyToClipboard(color.hex, color.name)}
                    className="flex items-center justify-between p-2 rounded-lg border border-slate-200/60 dark:border-slate-700/60 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className="h-8 w-12 rounded-md shadow-xs border border-black/10"
                        style={{ backgroundColor: color.hex }}
                      />
                      <div>
                        <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {color.name}
                        </div>
                        <div className="text-[11px] text-slate-400">{color.desc}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 font-mono text-xs text-slate-500">
                      <span>{color.hex}</span>
                      {copiedColor === color.hex ? (
                        <Check size={13} className="text-emerald-500" />
                      ) : (
                        <Copy size={13} className="text-slate-400" />
                      )}
                    </div>
                  </div>
                ))}
              </CardBody>
            </Card>

            {/* Slate Tech Neutral Ramp */}
            <Card>
              <CardHeader>
                <CardTitle>Slate Tech Neutral (Microchip & Surfaces)</CardTitle>
              </CardHeader>
              <CardBody className="space-y-2">
                {[
                  { name: 'Chip Rim Light', hex: '#6B7280', desc: 'Beveled edge 1-2px highlight' },
                  { name: 'Chip Body Top', hex: '#4B5563', desc: 'Gradient start of silicon package' },
                  { name: 'Chip Body Bottom', hex: '#1F2933', desc: 'Icon outline & chip gradient base' },
                  { name: 'Dark Surface Canvas', hex: '#0F172A', desc: 'Dark theme card surface' },
                  { name: 'Dark Window Base', hex: '#0B1220', desc: 'Desktop application window background' },
                  { name: 'Light Canvas', hex: '#F9FAFB', desc: 'Light theme window background' },
                ].map((color) => (
                  <div
                    key={color.hex}
                    onClick={() => copyToClipboard(color.hex, color.name)}
                    className="flex items-center justify-between p-2 rounded-lg border border-slate-200/60 dark:border-slate-700/60 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className="h-8 w-12 rounded-md shadow-xs border border-black/10"
                        style={{ backgroundColor: color.hex }}
                      />
                      <div>
                        <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {color.name}
                        </div>
                        <div className="text-[11px] text-slate-400">{color.desc}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 font-mono text-xs text-slate-500">
                      <span>{color.hex}</span>
                      {copiedColor === color.hex ? (
                        <Check size={13} className="text-emerald-500" />
                      ) : (
                        <Copy size={13} className="text-slate-400" />
                      )}
                    </div>
                  </div>
                ))}
              </CardBody>
            </Card>
          </div>
        </section>

        {/* Section 3: Do's and Don'ts */}
        <section className="space-y-4">
          <div>
            <h3 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              3. Icon Integrity: Do's & Don'ts
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Guidelines to maintain brand recognition, tactile depth, and optical balance.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* DO's */}
            <Card className="border-emerald-500/30">
              <CardHeader className="bg-emerald-500/5">
                <CardTitle className="text-emerald-700 dark:text-emerald-400 flex items-center gap-2">
                  <Check size={16} /> What to Do
                </CardTitle>
              </CardHeader>
              <CardBody className="p-5 space-y-3 text-xs text-slate-600 dark:text-slate-300">
                <div className="flex items-start gap-2">
                  <span className="font-bold text-emerald-600">✓</span>
                  <span><strong>Maintain clear space:</strong> Preserve minimum margin equal to pin height (80px on 1024 grid) on all four sides.</span>
                </div>
                <div className="flex items-start gap-2">
                  <span className="font-bold text-emerald-600">✓</span>
                  <span><strong>Use small variant for sizes ≤ 32px:</strong> Switch to flat fills, thicker strokes, and larger D for crisp pixel rendering.</span>
                </div>
                <div className="flex items-start gap-2">
                  <span className="font-bold text-emerald-600">✓</span>
                  <span><strong>Reserve green for active elements:</strong> Primary buttons, active nav pills, progress completions, and focus rings.</span>
                </div>
                <div className="flex items-start gap-2">
                  <span className="font-bold text-emerald-600">✓</span>
                  <span><strong>Keep tactile depth restrained:</strong> Use soft two-stop vertical gradients with subtle rim light; no heavy 3D extrusion or glow.</span>
                </div>
              </CardBody>
            </Card>

            {/* DON'Ts */}
            <Card className="border-rose-500/30">
              <CardHeader className="bg-rose-500/5">
                <CardTitle className="text-rose-700 dark:text-rose-400 flex items-center gap-2">
                  <ShieldAlert size={16} /> What NOT to Do
                </CardTitle>
              </CardHeader>
              <CardBody className="p-5 space-y-3 text-xs text-slate-600 dark:text-slate-300">
                <div className="flex items-start gap-2">
                  <span className="font-bold text-rose-600">✕</span>
                  <span><strong>Do not add pins on the left side:</strong> The left side belongs strictly to the open book; pins sit on top (2), right (4), and bottom (2) only.</span>
                </div>
                <div className="flex items-start gap-2">
                  <span className="font-bold text-rose-600">✕</span>
                  <span><strong>Do not add circuit traces inside the D:</strong> The letter D remains a clean, focal letterform with no interior micro-wires or doodles.</span>
                </div>
                <div className="flex items-start gap-2">
                  <span className="font-bold text-rose-600">✕</span>
                  <span><strong>Do not distort or stretch aspect ratios:</strong> The symbol must always be scaled uniformly with 1:1 proportion.</span>
                </div>
                <div className="flex items-start gap-2">
                  <span className="font-bold text-rose-600">✕</span>
                  <span><strong>Do not use harsh rainbow gradients:</strong> Stick to the approved two-stop green ramp and dark slate silicon ramp.</span>
                </div>
              </CardBody>
            </Card>
          </div>
        </section>
      </div>
    </div>
  )
}

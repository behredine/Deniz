// Back button: returns to the previously visited page using the route history
// stack in the app store, so the reader can hop between a document, its quiz
// and its knowledge map without routing through Home.

import { useReader } from '../../stores/useReader'
import { routeLabel, useApp, usePreviousRoute } from '../../stores/useApp'
import { Button } from '../ui/button'
import { clsx } from 'clsx'
import { ChevronLeft } from 'lucide-react'

export function BackButton({
  className,
  showLabel = false,
  label,
}: {
  className?: string
  /** Show the destination name next to the arrow, e.g. "Reader". */
  showLabel?: boolean
  /** Overrides the derived destination name. */
  label?: string
}) {
  const goBack = useApp((s) => s.goBack)
  const previous = usePreviousRoute()
  const document = useReader((s) => s.document)

  if (!previous) return null

  const destination = label ?? routeLabel(previous, document)
  const title = `Back to ${destination}`

  return (
    <Button
      variant="ghost"
      size={showLabel ? 'sm' : 'icon'}
      onClick={goBack}
      title={title}
      aria-label={title}
      className={clsx(
        'shrink-0 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100',
        showLabel && 'gap-1',
        className,
      )}
    >
      <ChevronLeft size={showLabel ? 14 : 16} />
      {showLabel && <span className="truncate">{destination}</span>}
    </Button>
  )
}

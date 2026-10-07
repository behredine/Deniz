import React, { Component, type ReactNode } from 'react'
import { AlertTriangle, RotateCcw, Home } from 'lucide-react'
import { Button } from '../ui/button'
import { useApp } from '../../stores/useApp'

import { trackAppError } from '../../lib/telemetry'

interface Props {
  children: ReactNode
}

interface State {
  hasError: boolean
  error: Error | null
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props)
    this.state = { hasError: false, error: null }
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error }
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('Unhandled app error caught by ErrorBoundary:', error, info)
    trackAppError(error, 'react_error_boundary')
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null })
  }

  handleGoHome = () => {
    this.setState({ hasError: false, error: null })
    useApp.getState().setRoute({ name: 'library' })
  }

  handleCopyDiagnostic = () => {
    const diag = `Deniz Error Report\nDate: ${new Date().toISOString()}\nMessage: ${this.state.error?.message || 'Unknown'}\nStack:\n${this.state.error?.stack || 'No stack trace available'}`
    void navigator.clipboard.writeText(diag)
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-full w-full flex-1 flex-col items-center justify-center p-8 text-center bg-slate-50 dark:bg-slate-900">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 shadow-sm dark:bg-amber-950/40 dark:text-amber-400">
            <AlertTriangle size={28} />
          </div>
          <h2 className="mt-4 text-base font-semibold text-slate-800 dark:text-slate-100">
            We couldn't load this screen
          </h2>
          <p className="mt-1.5 max-w-md text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            An unexpected issue occurred while displaying this page. You can try again or return to your library.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
            <Button variant="secondary" size="sm" onClick={this.handleReset} className="flex items-center gap-1.5">
              <RotateCcw size={13} />
              Try again
            </Button>
            <Button size="sm" onClick={this.handleGoHome} className="flex items-center gap-1.5">
              <Home size={13} />
              Return to Library
            </Button>
            <Button variant="ghost" size="sm" onClick={this.handleCopyDiagnostic} className="text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-300">
              Copy diagnostic info
            </Button>
          </div>
        </div>
      )
    }

    return this.props.children
  }
}

import React, { Component, type ReactNode } from 'react'
import { AlertTriangle, RotateCcw, Home } from 'lucide-react'
import { Button } from '../ui/button'
import { useApp } from '../../stores/useApp'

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
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null })
  }

  handleGoHome = () => {
    this.setState({ hasError: false, error: null })
    useApp.getState().setRoute({ name: 'library' })
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-full w-full flex-1 flex-col items-center justify-center p-8 text-center bg-slate-50 dark:bg-slate-900">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 shadow-sm dark:bg-rose-950/40 dark:text-rose-400">
            <AlertTriangle size={28} />
          </div>
          <h2 className="mt-4 text-base font-semibold text-slate-800 dark:text-slate-100">
            Something went wrong
          </h2>
          <p className="mt-1.5 max-w-md text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            {this.state.error?.message || 'An error occurred while loading this view.'}
          </p>
          <div className="mt-6 flex items-center gap-3">
            <Button variant="secondary" size="sm" onClick={this.handleReset} className="flex items-center gap-1.5">
              <RotateCcw size={13} />
              Try again
            </Button>
            <Button size="sm" onClick={this.handleGoHome} className="flex items-center gap-1.5">
              <Home size={13} />
              Return to Library
            </Button>
          </div>
        </div>
      )
    }

    return this.props.children
  }
}

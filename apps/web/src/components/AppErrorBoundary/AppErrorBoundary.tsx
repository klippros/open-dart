import { Component } from 'react'
import type { ErrorInfo, ReactNode } from 'react'
import { AppErrorFallback } from '../AppErrorFallback/AppErrorFallback'

interface AppErrorBoundaryProps {
  children: ReactNode
  /** Clear the caught error by remounting this boundary from the parent. */
  onReset?: () => void
}

interface AppErrorBoundaryState {
  error: Error | null
}

export class AppErrorBoundary extends Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
  constructor(props: AppErrorBoundaryProps) {
    super(props)
    this.state = { error: null }
  }

  static getDerivedStateFromError(error: Error): AppErrorBoundaryState {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Unexpected app error', error, info.componentStack)
  }

  render(): ReactNode {
    const { error } = this.state
    if (error !== null) {
      return <AppErrorFallback error={error} onReset={this.props.onReset} />
    }

    return this.props.children
  }
}

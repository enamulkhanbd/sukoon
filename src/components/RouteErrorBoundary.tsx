import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RefreshCw, Home } from 'lucide-react';
import { PillButton } from './ui';

interface RouteErrorBoundaryProps {
  resetKey: string;
  onGoHome?: () => void;
  children: ReactNode;
}

interface RouteErrorBoundaryState {
  hasError: boolean;
}

export class RouteErrorBoundary extends Component<
  RouteErrorBoundaryProps,
  RouteErrorBoundaryState
> {
  state: RouteErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): RouteErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.warn('[Sukoon] Route render error:', error, info.componentStack);
  }

  componentDidUpdate(prevProps: RouteErrorBoundaryProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false });
    }
  }

  private handleRetry = () => {
    this.setState({ hasError: false });
  };

  private handleReload = () => {
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  private handleGoHome = () => {
    this.setState({ hasError: false });
    this.props.onGoHome?.();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-dvh paper-frame flex flex-col items-center justify-center px-6 text-center">
        <div className="max-w-sm space-y-3">
          <h1
            className="text-base font-medium"
            style={{ color: 'var(--text-primary)' }}
          >
            পৃষ্ঠাটি লোড করা যায়নি
          </h1>
          <p
            className="text-sm leading-relaxed"
            style={{ color: 'var(--text-secondary)' }}
          >
            নেটওয়ার্ক বা নতুন আপডেটের কারণে সাময়িক সমস্যা হয়েছে। আবার চেষ্টা করুন
            অথবা পেজটি রিলোড করুন।
          </p>
          <div className="pt-2 flex flex-wrap items-center justify-center gap-2.5">
            <PillButton variant="primary" onClick={this.handleReload}>
              <RefreshCw className="w-4 h-4" />
              <span>রিলোড করুন</span>
            </PillButton>
            <PillButton variant="soft" onClick={this.handleRetry}>
              আবার চেষ্টা করুন
            </PillButton>
            {this.props.onGoHome && (
              <PillButton variant="subtle" onClick={this.handleGoHome}>
                <Home className="w-4 h-4" />
                <span>হোমে ফিরুন</span>
              </PillButton>
            )}
          </div>
        </div>
      </div>
    );
  }
}

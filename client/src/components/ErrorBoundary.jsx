import { Component } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      message: error?.message || 'An unexpected rendering error occurred.',
    };
  }

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[100dvh] flex items-center justify-center px-4 bg-classic-light-bg dark:bg-classic-dark-bg text-classic-light-text dark:text-classic-dark-text">
          <div className="max-w-md w-full rounded-2xl border border-classic-light-border dark:border-classic-dark-border bg-white dark:bg-classic-dark-input p-6 text-center space-y-4 shadow-lg">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-500/12 text-red-500">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h1 className="text-base font-semibold">Something went wrong</h1>
              <p className="text-xs text-classic-light-muted dark:text-classic-dark-muted break-words">
                {this.state.message}
              </p>
            </div>
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-medium text-white bg-[#10A37F] hover:bg-[#0E8F6F] transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reload NOVA AI</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

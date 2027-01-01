import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error?.message || 'Unexpected error occurred.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#080B12] text-[#E5E7EB] flex items-center justify-center p-6">
          <div className="surface-card max-w-md w-full p-6 text-center">
            <AlertTriangle className="w-10 h-10 text-[#FBBF24] mx-auto mb-3" />
            <h1 className="text-lg font-semibold">Something went wrong</h1>
            <p className="text-sm text-[#94A3B8] mt-2">
              Your local data in IndexedDB has not been deleted. Try reloading the app.
            </p>
            <p className="text-xs text-[#94A3B8]/80 font-mono mt-3 break-words bg-[#080B12] rounded-lg p-2">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="touch-target mt-5 inline-flex items-center gap-2 px-4 rounded-xl bg-[#22D3EE] text-[#080B12] text-sm font-semibold"
            >
              <RotateCcw className="w-4 h-4" />
              Reload app
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

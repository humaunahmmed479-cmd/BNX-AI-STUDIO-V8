import React from 'react';
import { AlertTriangle, RotateCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Unexpected application error.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 flex flex-col items-center justify-center bg-[#070B14] p-6 text-center text-slate-100">
          <div className="max-w-md rounded-3xl border border-rose-500/35 bg-slate-900/90 p-6 shadow-2xl">
            <AlertTriangle className="mx-auto mb-3 h-10 w-10 text-rose-400" />
            <h2 className="font-display text-lg font-bold">BNX AI STUDIO Error</h2>
            <p className="mt-2 break-words text-xs text-slate-300">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-cyan-600 px-5 text-xs font-bold text-white"
            >
              <RotateCw className="h-4 w-4" />
              Reload Studio
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

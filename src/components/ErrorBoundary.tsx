import React from 'react';
import { RefreshCw, AlertTriangle } from 'lucide-react';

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
      message: error.message || 'Ocurrió un error inesperado.',
    };
  }

  override componentDidCatch(error: Error) {
    console.error('VibeGraNM ErrorBoundary:', error);
  }

  override render() {
    if (this.state.hasError) {
      const isQuota = this.state.message.toLowerCase().includes('quota exceeded');
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F6F8F9] dark:bg-[#0B0F12] p-6">
          <div className="max-w-md w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13191E] p-8 text-center">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
              {isQuota ? 'Límite diario alcanzado' : 'Algo interrumpió la conexión'}
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              {isQuota
                ? 'Se alcanzó la cuota gratuita diaria de Firestore. La cuota se restablece al día siguiente (medianoche hora del Pacífico).'
                : 'No pudimos completar esta operación en línea. Puedes recargar para continuar.'}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 inline-flex items-center gap-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white px-5 py-2.5 text-sm font-medium transition-colors cursor-pointer"
            >
              <RefreshCw className="h-4 w-4" />
              Recargar VibeGraNM
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

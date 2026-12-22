import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
  scope?: string;
}

interface State {
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error(`TermX UI error (${this.props.scope ?? 'app'}):`, error, info.componentStack);
  }

  render(): ReactNode {
    const { error } = this.state;
    if (!error) return this.props.children;

    return (
      <div className="flex h-full w-full items-center justify-center bg-canvas p-6 text-fg-primary">
        <div className="popover-surface w-full max-w-md space-y-3 rounded-[8px] p-5 text-[12px]">
          <div className="flex items-center gap-2 text-[14px] font-semibold text-danger-text">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>Erro ao renderizar {this.props.scope ?? 'interface'}</span>
          </div>
          <p className="rounded-[5px] border border-danger-border bg-danger-bg px-3 py-2 font-mono text-[11px] text-danger-text break-words">
            {error.message || 'Erro desconhecido'}
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => this.setState({ error: null })}
              className="btn-secondary"
            >
              Tentar novamente
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="btn-primary"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Recarregar</span>
            </button>
          </div>
        </div>
      </div>
    );
  }
}

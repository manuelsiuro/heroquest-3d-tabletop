import { Component, ReactNode } from 'react';
import { t } from '../../i18n';

/** Shows a way back instead of a blank page if a screen crashes. */
export class ErrorBoundary extends Component<{ children: ReactNode; onReset(): void }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error) {
    console.error(error);
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="flex h-full items-center justify-center p-6">
        <div className="panel max-w-md p-6 text-center">
          <p className="font-display mb-2 text-xl text-brass-hi">{t('misc.crash')}</p>
          <p className="nums mb-4 text-xs break-words text-ash">{this.state.error.message}</p>
          <button
            className="btn btn-primary"
            onClick={() => {
              this.setState({ error: null });
              this.props.onReset();
            }}
          >
            {t('menu.title')}
          </button>
        </div>
      </div>
    );
  }
}

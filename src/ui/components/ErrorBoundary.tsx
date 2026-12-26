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
        <div className="forge-ui f-panel max-w-md px-8 py-7 text-center [--fw:20px]" role="alert">
          <p className="f-title mb-2 text-[1.3rem]">{t('misc.crash')}</p>
          <p className="mb-5 text-[0.82rem] break-words text-[#a8977a]">{this.state.error.message}</p>
          <button
            className="f-btn f-btn-ember"
            autoFocus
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

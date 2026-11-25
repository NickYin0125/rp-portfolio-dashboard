import { Component, type ReactNode } from 'react';
import { t } from '../i18n/t';

/** Keeps a rendering fault in one view from blanking the whole portfolio. */
export class ErrorBoundary extends Component<{ children: ReactNode; resetKey: string }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidUpdate(prev: { resetKey: string }) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null });
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <main className="page" id="main">
        <div className="notfound" role="alert">
          <h1>{t('error.view')}</h1>
          <p>{this.state.error.message}</p>
          <a className="btn" href="#/">
            {t('nav.backToOverview')}
          </a>
        </div>
      </main>
    );
  }
}

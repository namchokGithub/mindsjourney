import { Component, type ReactNode } from 'react';

/** WebGL failures throw while the canvas renders. The rest of the app must keep working. */
export class ErrorBoundary extends Component<{ children: ReactNode; onError: () => void }> {
  state = { hasFailed: false };

  static getDerivedStateFromError() {
    return { hasFailed: true };
  }

  componentDidCatch() {
    this.props.onError();
  }

  render() {
    return this.state.hasFailed ? null : this.props.children;
  }
}

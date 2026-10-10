import { Component, type ReactNode } from 'react';

/** Last-resort guard so a rendering bug never leaves a blank page. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="boot" role="alert">
        <h1>Four Banners · 四旗</h1>
        <p>Something went wrong while drawing the interface. · 介面顯示發生錯誤。</p>
        <button type="button" className="btn btn--primary" onClick={() => window.location.reload()}>
          Reload · 重新載入
        </button>
      </div>
    );
  }
}

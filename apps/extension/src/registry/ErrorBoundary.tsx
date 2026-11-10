import { Component, ComponentChildren } from 'preact';

interface Props {
  widgetName: string;
  children: ComponentChildren;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class WidgetErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    errorMessage: '',
  };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error.message || 'Unknown widget error',
    };
  }

  componentDidCatch(error: Error) {
    console.error(`[SlimBar] Widget "${this.props.widgetName}" crashed:`, error);
  }

  handleRetry = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div class="sb-widget-card" style={{ borderLeft: '3px solid var(--sb-danger)' }}>
          <div class="sb-widget-header">
            <span style={{ color: 'var(--sb-danger)', fontWeight: 600 }}>
              {this.props.widgetName} Paused
            </span>
            <button
              onClick={this.handleRetry}
              class="sb-btn-icon"
              title="Retry loading widget"
              style={{ fontSize: '11px', padding: '2px 6px' }}
            >
              Retry
            </button>
          </div>
          <p style={{ fontSize: '11px', color: 'var(--sb-text-muted)' }}>
            This widget encountered an issue and was safely isolated.
          </p>
        </div>
      );
    }

    return this.props.children;
  }
}


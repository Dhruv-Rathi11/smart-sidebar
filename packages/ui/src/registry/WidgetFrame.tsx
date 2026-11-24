import { Component, ComponentType, h } from 'preact';
import type * as preact from 'preact';
import { WidgetSize } from '@slimbar/shared';
import { WidgetDef } from './types';

export interface WidgetFrameProps {
  widget: WidgetDef;
  size?: WidgetSize;
  onSizeChange?: (size: WidgetSize) => void;
  loader?: () => Promise<{ default?: ComponentType<{ size: WidgetSize }>; Component?: ComponentType<{ size: WidgetSize }> } | any>;
  [key: string]: any;
}

interface WidgetFrameState {
  hasError: boolean;
  errorMessage: string;
  size: WidgetSize;
  lazyComponent: ComponentType<{ size: WidgetSize }> | null;
  isLoading: boolean;
}

export class WidgetFrame extends Component<WidgetFrameProps, WidgetFrameState> {
  constructor(props: WidgetFrameProps) {
    super(props);
    const initialSize = props.size || (props.widget.sizes && props.widget.sizes[0]) || 'compact';
    this.state = {
      hasError: false,
      errorMessage: '',
      size: initialSize,
      lazyComponent: null,
      isLoading: Boolean(props.loader),
    };
  }

  static getDerivedStateFromError(error: Error): Partial<WidgetFrameState> {
    return {
      hasError: true,
      errorMessage: error?.message || 'Error occurred',
    };
  }

  componentDidCatch(error: Error) {
    console.error(`[SlimBar] Widget "${this.props.widget.name}" crashed:`, error);
  }

  componentDidMount() {
    if (this.props.loader) {
      this.loadComponent();
    }
  }

  loadComponent = async () => {
    if (!this.props.loader) return;
    this.setState({ isLoading: true, hasError: false });
    try {
      const module = await this.props.loader();
      const Comp = module.default || module.Component || module;
      this.setState({ lazyComponent: Comp, isLoading: false });
    } catch (err: any) {
      this.setState({
        hasError: true,
        errorMessage: err?.message || 'Failed to dynamically import widget',
        isLoading: false,
      });
    }
  };

  handleReload = () => {
    this.setState({ hasError: false, errorMessage: '' }, () => {
      if (this.props.loader) {
        this.loadComponent();
      }
    });
  };

  handleToggleCollapse = () => {
    const nextSize: WidgetSize = this.state.size === 'expanded' ? 'compact' : 'expanded';
    this.setState({ size: nextSize });
    if (this.props.onSizeChange) {
      this.props.onSizeChange(nextSize);
    }
  };

  render() {
    const { widget, loader, onSizeChange, size: _propSize, ...restProps } = this.props;
    const { hasError, size, lazyComponent, isLoading } = this.state;

    // Error state
    if (hasError) {
      return (
        <div class="sb-widget-frame sb-widget-card sb-widget-error" style={{
          background: 'var(--surface, #1e293b)',
          border: '1px solid #ef4444',
          borderRadius: '10px',
          padding: '12px',
          margin: '8px 0',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
            <span style={{ fontSize: '12px', fontWeight: 700, color: '#ef4444' }}>
              ⚠️ {widget.name}
            </span>
            <button
              onClick={this.handleReload}
              class="sb-btn sb-btn-reload"
              aria-label="Reload widget"
              style={{
                background: '#ef4444',
                color: '#fff',
                border: 'none',
                borderRadius: '4px',
                padding: '2px 8px',
                fontSize: '11px',
                cursor: 'pointer',
              }}
            >
              Reload
            </button>
          </div>
          <p style={{ margin: 0, fontSize: '11px', color: 'var(--fg-muted, #94a3b8)' }}>
            This widget crashed, reload
          </p>
        </div>
      );
    }

    const Comp = lazyComponent || widget.Component;

    return (
      <div
        class={`sb-widget-frame sb-widget-card sb-size-${size}`}
        data-widget-id={widget.id}
        style={{
          background: 'var(--surface, #1e293b)',
          border: '1px solid var(--border, rgba(51, 65, 85, 0.7))',
          borderRadius: '10px',
          padding: '12px',
          margin: '8px 0',
          transition: 'all 180ms cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      >
        {/* Widget Header */}
        <div
          class="sb-widget-header"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: size === 'compact' ? '6px' : '10px',
            userSelect: 'none',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 600 }}>
            <span class="sb-widget-icon">{widget.icon}</span>
            <span class="sb-widget-name">{widget.name}</span>
          </div>

          {/* Collapse Toggle */}
          <button
            onClick={this.handleToggleCollapse}
            class="sb-collapse-toggle"
            aria-label={size === 'expanded' ? 'Collapse widget' : 'Expand widget'}
            title={size === 'expanded' ? 'Collapse widget' : 'Expand widget'}
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--fg-muted, #94a3b8)',
              cursor: 'pointer',
              fontSize: '11px',
              padding: '2px 6px',
              borderRadius: '4px',
            }}
          >
            {size === 'expanded' ? '▲' : '▼'}
          </button>
        </div>

        {/* Dynamic Import Loader or Widget Component */}
        <div class="sb-widget-content">
          {isLoading ? (
            <div class="sb-widget-loading" style={{ fontSize: '11px', color: 'var(--fg-muted, #94a3b8)', padding: '8px 0', textAlign: 'center' }}>
              Loading...
            </div>
          ) : (
            Comp && h(Comp as any, { size, ...restProps })
          )}
        </div>
      </div>
    );
  }
}

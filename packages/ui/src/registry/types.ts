import type { WidgetSize } from '@slimbar/shared';
import type * as preact from 'preact';

export interface WidgetDef {
  id: string;
  name: string;
  icon: string;
  defaultEnabled: boolean;
  sizes: WidgetSize[];
  Component: (p: { size: WidgetSize }) => preact.JSX.Element;
  settingsSchema?: Record<
    string,
    {
      type: 'string' | 'number' | 'list';
      label: string;
      default: unknown;
    }
  >;
  proOnly?: boolean;
}

export interface WidgetProps {
  size: WidgetSize;
  settings?: Record<string, any>;
  onResize?: (size: WidgetSize) => void;
}

export interface WidgetRegistryEntry {
  id: string;
  name: string;
  icon: string;
  component: preact.ComponentType<WidgetProps>;
}

import { ComponentChildren, ComponentType } from 'preact';
import { WidgetId, WidgetSize } from '@slimbar/shared';

export interface WidgetProps {
  size: WidgetSize;
  settings?: Record<string, any>;
  onResize?: (size: WidgetSize) => void;
}

export interface WidgetRegistryEntry {
  id: WidgetId;
  name: string;
  icon: string;
  component: ComponentType<WidgetProps>;
}


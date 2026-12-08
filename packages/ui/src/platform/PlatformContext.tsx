import { createContext, ComponentChildren, h } from 'preact';
import { useContext, useEffect } from 'preact/hooks';
import type {
  StoragePort,
  SecretsPort,
  MediaPort,
  NotifyPort,
  SchedulerPort,
  AuthPort,
  ShortcutPort,
  HttpPort,
  StatsPort,
  PlatformInfo,
} from '@slimbar/shared';
import { setActiveStoragePort } from '../lib/storage';
import { setActiveSchedulerPort } from '../lib/alarms';
import { setActiveAuthPort } from '../lib/calendar';
import { setActiveHttpPort } from '../lib/http';

export interface PlatformPorts {
  storage: StoragePort;
  secrets?: SecretsPort;
  media: MediaPort;
  notify: NotifyPort;
  scheduler: SchedulerPort;
  auth: AuthPort;
  shortcuts?: ShortcutPort;
  http?: HttpPort;
  stats?: StatsPort;
  isDockExpanded?: boolean;
  info: PlatformInfo;
}

const PlatformContext = createContext<PlatformPorts | null>(null);

export interface PlatformProviderProps {
  platform: PlatformPorts;
  children?: ComponentChildren;
}

export function PlatformProvider({ platform, children }: PlatformProviderProps) {
  setActiveStoragePort(platform.storage);
  setActiveSchedulerPort(platform.scheduler);
  setActiveAuthPort(platform.auth);
  if (platform.http) {
    setActiveHttpPort(platform.http);
  }

  useEffect(() => {
    setActiveStoragePort(platform.storage);
    setActiveSchedulerPort(platform.scheduler);
    setActiveAuthPort(platform.auth);
    if (platform.http) {
      setActiveHttpPort(platform.http);
    }
  }, [platform.storage, platform.scheduler, platform.auth, platform.http]);

  return h(PlatformContext.Provider, { value: platform }, children);
}

export function usePlatform(): PlatformPorts {
  const ctx = useContext(PlatformContext);
  if (!ctx) {
    throw new Error('usePlatform must be used within a PlatformProvider');
  }
  return ctx;
}

export function useStorage(): StoragePort {
  return usePlatform().storage;
}

export function useMedia(): MediaPort {
  return usePlatform().media;
}

export function useNotify(): NotifyPort {
  return usePlatform().notify;
}

export function useScheduler(): SchedulerPort {
  return usePlatform().scheduler;
}

export function useAuth(): AuthPort {
  return usePlatform().auth;
}

export function useShortcuts(): ShortcutPort | undefined {
  return usePlatform().shortcuts;
}

export function useHttp(): HttpPort | undefined {
  return usePlatform().http;
}

export function useStats(): StatsPort | undefined {
  return usePlatform().stats;
}

export function useDockExpanded(): boolean {
  return usePlatform().isDockExpanded ?? true;
}

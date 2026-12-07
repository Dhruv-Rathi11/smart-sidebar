export * from './messages';
export * from './schemas';
export * from './constants';
export * from './pro';
export * from './ports';
export * from './sanitize';

// Aliases for layout & settings types
import type { Layout, Settings } from './schemas';
export type LayoutSync = Layout;
export type SettingsSync = Settings;

export {
  TaskItemSchema,
  PomodoroStateSchema,
  CalendarCacheSchema,
  LicenseLocalSchema,
  CustomCounterSchema,
  CountdownItemSchema,
  GitHubCacheSchema,
  LeetCodeStateSchema,
} from './schemas/storage';

export type {
  ThemeMode,
  BarPosition,
  ProfileLayout,
  TaskItem,
  PomodoroMode,
  PomodoroState,
  CustomCounter,
  CountdownItem,
  CalendarEvent,
  CalendarCache,
  LicenseLocal,
  GitHubCache,
  LeetCodeState,
  ExtensionLocalStorage,
} from './types/storage';

export type {
  MediaPlaybackStatus,
  MediaTrack,
  TabMediaState,
  MediaCommand,
  GlobalMediaState,
} from './types/media';

export type {
  WidgetId,
  WidgetManifest,
  LeetCodeStats,
  GitHubStats,
} from './types/widgets';

export type {
  LicensePlan,
  LicenseStatus,
  LicenseRecord,
  ActivationRecord,
  SyncBlobRecord,
  WaitlistRecord,
  WaitlistResponse,
  LicenseActivateResponse,
  LicenseValidateResponse,
  LicenseDeactivateResponse,
  SyncLayoutGetResponse,
  SyncLayoutPutResponse,
} from './types/api';

export * from './schemas/layout';

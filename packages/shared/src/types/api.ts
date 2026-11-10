export type LicensePlan = 'monthly' | 'yearly' | 'lifetime';
export type LicenseStatus = 'active' | 'cancelled' | 'expired' | 'refunded';

export interface LicenseRecord {
  id: string;
  key_hash: string;
  email: string;
  plan: LicensePlan;
  status: LicenseStatus;
  ls_order_id: string | null;
  ls_subscription_id: string | null;
  expires_at: number | null;
  max_devices: number;
  created_at: number;
}

export interface ActivationRecord {
  id: string;
  license_id: string;
  instance_id: string;
  name: string;
  created_at: number;
  last_seen_at: number;
}

export interface SyncBlobRecord {
  license_id: string;
  ciphertext: string;
  iv: string;
  salt: string;
  version: number;
  updated_at: number;
}

export interface WaitlistRecord {
  email: string;
  source: string;
  created_at: number;
}

// Request and response payloads
export interface WaitlistRequest {
  email: string;
  source?: string;
  turnstileToken: string;
}

export interface WaitlistResponse {
  success: boolean;
  message: string;
}

export interface LicenseActivateRequest {
  key: string;
  instanceId: string;
  deviceName?: string;
}

export interface LicenseActivateResponse {
  token: string;
  plan: LicensePlan;
  expiresAt: number | null;
  maxDevices: number;
  activeDevices: number;
}

export interface LicenseValidateRequest {
  token: string;
}

export interface LicenseValidateResponse {
  valid: boolean;
  plan: LicensePlan;
  expiresAt: number | null;
}

export interface LicenseDeactivateRequest {
  token: string;
  instanceId: string;
}

export interface LicenseDeactivateResponse {
  success: boolean;
  message: string;
}

export interface SyncLayoutGetRequest {
  token: string;
}

export interface SyncLayoutGetResponse {
  blob: {
    ciphertext: string;
    iv: string;
    salt: string;
    version: number;
    updatedAt: number;
  } | null;
}

export interface SyncLayoutPutRequest {
  token: string;
  ciphertext: string;
  iv: string;
  salt: string;
  version: number;
}

export interface SyncLayoutPutResponse {
  success: boolean;
  updatedAt: number;
}


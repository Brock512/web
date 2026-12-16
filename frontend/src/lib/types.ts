// Hand-written mirrors of backend/models/license.py — keep in sync.

export type LicenseType = "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "10" | "unlimited";
export type LicenseStatus = "unused" | "redeemed" | "revoked";

export const LICENSE_TYPES: LicenseType[] = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "unlimited"];

export function licenseLabel(t: LicenseType): string {
  if (t === "unlimited") return "Unlimited License";
  return `${t} Pop-up License`;
}

export interface MyLicense {
  license_id: string;
  key_hint: string;
  license_type: LicenseType;
  credits: number | null;
  status: LicenseStatus;
  redeemed_at: string | null;
  expires_at: string | null;
}

export interface AccountStatus {
  active: boolean;
  user_id: string | null;
  credits: number;
  unlimited: boolean;
  access_revoked: boolean;
  exhausted: boolean;
  exports_used: number;
  licenses: MyLicense[];
}

export interface ActivateResponse {
  result: "activated" | "device_added";
  message: string;
  account: AccountStatus;
  device_token?: string | null;
}

export interface GeneratedKey {
  id: string;
  key: string;
  license_type: LicenseType;
  credits: number | null;
}

export interface GenerateResponse {
  keys: GeneratedKey[];
}

export interface AdminLicense {
  id: string;
  key_hint: string;
  license_type: LicenseType;
  credits: number | null;
  status: LicenseStatus;
  expired: boolean;
  created_at: string;
  expires_at: string | null;
  redeemed_by: string | null;
  redeemed_at: string | null;
  revoked_at: string | null;
  device_limit: number;
  activated_devices: number;
  user_credits: number | null;
  user_unlimited: boolean | null;
}

export interface AdminUser {
  user_id: string;
  credits: number;
  unlimited: boolean;
  admin_unlimited: boolean;
  access_revoked: boolean;
  exports_used: number;
  license_count: number;
  device_count: number;
  created_at: string;
  last_seen: string | null;
}

export interface HistoryEvent {
  id: string;
  user_id: string | null;
  license_id: string | null;
  event: string;
  detail: string;
  created_at: string;
}

export interface DeviceInfo {
  id: string;
  user_agent: string;
  created_at: string;
  last_seen: string | null;
}

export interface AdminUserDetail {
  user: AdminUser;
  licenses: AdminLicense[];
  history: HistoryEvent[];
  devices: DeviceInfo[];
}

export interface AdminMe {
  email: string;
  role: "admin";
}

export interface AdminStats {
  total_keys: number;
  unused_keys: number;
  redeemed_keys: number;
  revoked_keys: number;
  users: number;
  exports: number;
}

export function fmtDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

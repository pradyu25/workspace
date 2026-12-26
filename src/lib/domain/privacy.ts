export type ConsentPurpose =
  | "terms_acceptance"
  | "privacy_acknowledgement"
  | "optional_analytics"
  | "optional_preferences";

export interface ConsentRecord {
  purpose: ConsentPurpose;
  policySlug: string;
  policyVersion: string;
  granted: boolean;
  recordedAt: string;
  withdrawnAt?: string | null;
}

export function isOptionalAnalyticsEnabled(records: ConsentRecord[]): boolean {
  const latest = [...records]
    .filter((r) => r.purpose === "optional_analytics")
    .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt))[0];
  if (!latest) return false; // Disabled by default
  return latest.granted && !latest.withdrawnAt;
}

export function requiresPolicyReacceptance(params: {
  records: ConsentRecord[];
  purpose: ConsentPurpose;
  currentVersion: string;
}): boolean {
  const latest = [...params.records]
    .filter((r) => r.purpose === params.purpose && r.granted && !r.withdrawnAt)
    .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt))[0];
  if (!latest) return true;
  return latest.policyVersion !== params.currentVersion;
}

export function computeRetentionCutoff(retentionDays: number, now = new Date()): Date {
  const safeDays = Math.max(1, Math.trunc(retentionDays));
  return new Date(now.getTime() - safeDays * 86_400_000);
}

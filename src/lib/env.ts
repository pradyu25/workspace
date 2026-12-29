export const publicEnv = {
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
  appUrl: process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
  productName: process.env.NEXT_PUBLIC_PRODUCT_NAME ?? "Peerup Collective",
  oauthProviders: (process.env.NEXT_PUBLIC_OAUTH_PROVIDERS ?? "")
    .split(",")
    .map((p) => p.trim().toLowerCase())
    .filter((p) => p === "google" || p === "azure"),
  operatorLegalName: process.env.NEXT_PUBLIC_OPERATOR_LEGAL_NAME ?? "",
  operatorContactEmail: process.env.NEXT_PUBLIC_OPERATOR_CONTACT_EMAIL ?? "",
  operatorAddress: process.env.NEXT_PUBLIC_OPERATOR_ADDRESS ?? "",
  governingJurisdiction: process.env.NEXT_PUBLIC_GOVERNING_JURISDICTION ?? "",
  privacyPolicyVersion: process.env.NEXT_PUBLIC_PRIVACY_POLICY_VERSION ?? "1.0.0-template",
  termsVersion: process.env.NEXT_PUBLIC_TERMS_VERSION ?? "1.0.0-template",
};

export function isSupabasePublicConfigured(): boolean {
  return Boolean(publicEnv.supabaseUrl && publicEnv.supabaseAnonKey);
}

export function getServerEnv() {
  return {
    databaseUrl: process.env.DATABASE_URL ?? "",
    databaseSsl: process.env.DATABASE_SSL === "true",
    databasePoolMax: Math.min(Math.max(Number(process.env.DATABASE_POOL_MAX ?? "10"), 1), 25),
    serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY ?? "",
    storageBucket: process.env.SUPABASE_STORAGE_BUCKET ?? "peerup-private-files",
    signingSecret: process.env.PEERUP_SIGNING_SECRET ?? process.env.ORBIT_SIGNING_SECRET ?? "",
    maxUploadBytes: Number(
      process.env.PEERUP_MAX_UPLOAD_BYTES ??
        process.env.ORBIT_MAX_UPLOAD_BYTES ??
        String(25 * 1024 * 1024)
    ),
    defaultStorageQuotaBytes: Number(
      process.env.PEERUP_DEFAULT_ORG_STORAGE_QUOTA_BYTES ??
        process.env.ORBIT_DEFAULT_ORG_STORAGE_QUOTA_BYTES ??
        String(512 * 1024 * 1024)
    ),
    clamavScanUrl: process.env.CLAMAV_SCAN_URL ?? "",
    allowUnscannedDownloads:
      (process.env.PEERUP_ALLOW_UNSCANNED_DOWNLOADS ?? process.env.ORBIT_ALLOW_UNSCANNED_DOWNLOADS) ===
      "true",
    smtpHost: process.env.SMTP_HOST ?? "",
    cronSecret: process.env.CRON_SECRET ?? "",
  };
}

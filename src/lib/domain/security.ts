import crypto from "node:crypto";

const DANGEROUS_EXTENSIONS = new Set([
  ".exe",
  ".bat",
  ".cmd",
  ".com",
  ".msi",
  ".ps1",
  ".vbs",
  ".scr",
  ".dll",
  ".sh",
  ".jar",
  ".htm",
  ".html",
  ".svg",
]);

const PREVIEWABLE_MIMES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "application/pdf",
  "text/plain",
  "text/csv",
  "audio/mpeg",
  "audio/wav",
  "video/mp4",
  "video/webm",
]);

export function sanitizeFileName(rawName: string): string {
  const base = rawName.split(/[\\/]/).pop() ?? "file";
  const cleaned = base
    .replace(/[\u0000-\u001f\u007f<>:"/\\|?*]+/g, "_")
    .replace(/\.{2,}/g, ".")
    .trim()
    .slice(0, 180);
  return cleaned || "file";
}

export function isBlockedUploadExtension(fileName: string): boolean {
  const lower = fileName.toLowerCase();
  const dot = lower.lastIndexOf(".");
  if (dot === -1) return false;
  return DANGEROUS_EXTENSIONS.has(lower.slice(dot));
}

export function isSafePreviewMime(mimeType: string): boolean {
  return PREVIEWABLE_MIMES.has(mimeType.toLowerCase().split(";")[0].trim());
}

export function buildTenantStoragePath(params: {
  organisationId: string;
  fileId: string;
  version: number;
  fileName: string;
}): string {
  const safeName = sanitizeFileName(params.fileName);
  if (
    params.organisationId.includes("/") ||
    params.organisationId.includes("..") ||
    params.fileId.includes("/") ||
    params.fileId.includes("..")
  ) {
    throw new Error("Invalid storage path segment");
  }
  return `org/${params.organisationId}/files/${params.fileId}/v${params.version}/${safeName}`;
}

export function buildSafeDownloadHeaders(fileName: string, mimeType: string, inlinePreview: boolean): Record<string, string> {
  const safeName = sanitizeFileName(fileName).replace(/"/g, "");
  const allowInline = inlinePreview && isSafePreviewMime(mimeType);
  return {
    "Content-Disposition": `${allowInline ? "inline" : "attachment"}; filename="${safeName}"`,
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "private, no-store",
    "Content-Security-Policy": "sandbox; default-src 'none'",
  };
}

/**
 * Strips script/event-handler/dangerous-protocol HTML before rendering rich text.
 * Use in addition to Tiptap's ProseMirror schema enforcement.
 */
export function sanitizeRichTextHtml(html: string): string {
  if (!html) return "";
  return html
    .replace(/<\s*(script|style|iframe|object|embed|form|svg|math)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, "")
    .replace(/<\s*(script|style|iframe|object|embed|form|input|meta|link|base)[^>]*\/?>/gi, "")
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(href|src)\s*=\s*(?:"\s*(?:javascript|vbscript|data:text\/html)[^"]*"|'\s*(?:javascript|vbscript|data:text\/html)[^']*')/gi, '$1="#"');
}

export function generateSecureToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString("base64url");
}

export function hashToken(token: string, pepper = ""): string {
  return crypto.createHash("sha256").update(`${pepper}:${token}`).digest("hex");
}

export function validateUploadPolicy(params: {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  maxUploadBytes: number;
  storageUsedBytes: number;
  storageQuotaBytes: number;
}): { allowed: boolean; error?: string; scanRequired: boolean } {
  const safeName = sanitizeFileName(params.fileName);
  if (isBlockedUploadExtension(safeName)) {
    return {
      allowed: false,
      error: "This file extension is blocked for security reasons",
      scanRequired: true,
    };
  }
  if (params.sizeBytes <= 0 || params.sizeBytes > params.maxUploadBytes) {
    return {
      allowed: false,
      error: `File size exceeds the configured limit of ${params.maxUploadBytes} bytes`,
      scanRequired: true,
    };
  }
  if (params.storageUsedBytes + params.sizeBytes > params.storageQuotaBytes) {
    return {
      allowed: false,
      error: "Organisation storage quota would be exceeded by this upload",
      scanRequired: true,
    };
  }
  return { allowed: true, scanRequired: true };
}

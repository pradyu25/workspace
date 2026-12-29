import crypto from "node:crypto";
import sanitizeHtml from "sanitize-html";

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
  ".xhtml",
  ".xml",
  ".svg",
  ".svgz",
  ".js",
  ".mjs",
  ".cjs",
  ".php",
  ".py",
  ".rb",
  ".hta",
  ".lnk",
  ".docm",
  ".xlsm",
  ".pptm",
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
    .replace(/[. ]+$/g, "")
    .trim()
    .slice(0, 180);
  return cleaned || "file";
}

export function isBlockedUploadExtension(fileName: string): boolean {
  const lower = fileName.trim().replace(/[. ]+$/g, "").toLowerCase();
  const parts = lower.split(".");
  if (parts.length < 2) return false;
  // Block both final extension and disguised double extensions like report.html.txt
  const lastExt = `.${parts[parts.length - 1]}`;
  if (DANGEROUS_EXTENSIONS.has(lastExt)) return true;
  if (parts.length >= 3) {
    const prevExt = `.${parts[parts.length - 2]}`;
    if (DANGEROUS_EXTENSIONS.has(prevExt)) return true;
  }
  return false;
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
 * Strictly sanitizes rich-text HTML via sanitize-html allowlist before storage or rendering.
 */
export function sanitizeRichTextHtml(html: string): string {
  if (!html) return "";
  return sanitizeHtml(html, {
    allowedTags: [
      "h1", "h2", "h3", "h4", "p", "br", "hr",
      "strong", "b", "em", "i", "u", "s", "code", "pre",
      "blockquote", "ul", "ol", "li",
      "a", "table", "thead", "tbody", "tr", "th", "td",
    ],
    allowedAttributes: {
      a: ["href", "target", "rel"],
      th: ["colspan", "rowspan"],
      td: ["colspan", "rowspan"],
    },
    allowedSchemes: ["http", "https", "mailto"],
    allowProtocolRelative: false,
    disallowedTagsMode: "discard",
    transformTags: {
      a: (tagName, attribs) => ({
        tagName,
        attribs: {
          ...attribs,
          rel: "noopener noreferrer nofollow",
          target: "_blank",
        },
      }),
    },
  });
}

export function generateSecureToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString("base64url");
}

export function hashToken(token: string, pepper = ""): string {
  if (pepper) {
    return crypto.createHmac("sha256", pepper).update(token).digest("hex");
  }
  return crypto.createHash("sha256").update(`:${token}`).digest("hex");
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

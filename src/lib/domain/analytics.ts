const FORBIDDEN_KEYS = new Set([
  "password",
  "token",
  "secret",
  "authorization",
  "cookie",
  "email",
  "phone",
  "body",
  "message",
  "content",
  "contenthtml",
  "content_html",
  "ssn",
]);

/**
 * Strips sensitive fields so first-party analytics never stores messages,
 * credentials, document content, or unnecessary personal data.
 */
export function sanitizeAnalyticsProperties(
  properties: Record<string, unknown>
): Record<string, string | number | boolean> {
  const clean: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(properties)) {
    const normalized = key.toLowerCase();
    if (FORBIDDEN_KEYS.has(normalized)) continue;
    if (
      typeof value === "string" &&
      value.length <= 120
    ) {
      clean[key] = value;
    } else if (typeof value === "number" && Number.isFinite(value)) {
      clean[key] = value;
    } else if (typeof value === "boolean") {
      clean[key] = value;
    }
  }
  return clean;
}

/**
 * Lightweight parser for smart `@mentions` and `#PROJECT-CODE` references
 * inside comments, documents, and messages.
 */
export interface ParsedTokens {
  mentions: string[];
  projectCodes: string[];
}

export function extractSmartTokens(text: string): ParsedTokens {
  const mentions = Array.from(
    new Set(
      Array.from(text.matchAll(/(?:^|\s)@([a-zA-Z0-9._-]{2,32})/g), (m) => m[1].toLowerCase())
    )
  );
  const projectCodes = Array.from(
    new Set(
      Array.from(text.matchAll(/(?:^|\s)#([a-zA-Z]{2,10}-\d{1,5})/g), (m) => m[1].toUpperCase())
    )
  );
  return { mentions, projectCodes };
}

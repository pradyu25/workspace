export function buildNotificationDedupKey(params: {
  recipientId: string;
  category: string;
  entityType?: string | null;
  entityId?: string | null;
  bucket?: string;
}): string {
  const dayBucket = params.bucket ?? new Date().toISOString().slice(0, 10);
  return [
    params.category,
    params.entityType ?? "general",
    params.entityId ?? "none",
    params.recipientId,
    dayBucket,
  ].join(":");
}

export function shouldDeliverNotification(params: {
  inAppEnabled: boolean;
  mentionsOnly: boolean;
  category: string;
  isMention: boolean;
}): boolean {
  if (!params.inAppEnabled) return false;
  if (params.category === "security") return true;
  if (params.mentionsOnly && !params.isMention) return false;
  return true;
}

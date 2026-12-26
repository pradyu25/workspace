export interface AutomationCondition {
  field: string;
  operator: "equals" | "not_equals" | "contains" | "gt" | "lt";
  value: string | number | boolean;
}

export function evaluateConditions(
  conditions: AutomationCondition[],
  payload: Record<string, unknown>
): boolean {
  return conditions.every((cond) => {
    const actual = payload[cond.field];
    switch (cond.operator) {
      case "equals":
        return actual === cond.value;
      case "not_equals":
        return actual !== cond.value;
      case "contains":
        return typeof actual === "string" && typeof cond.value === "string"
          ? actual.toLowerCase().includes(cond.value.toLowerCase())
          : Array.isArray(actual) && actual.includes(cond.value);
      case "gt":
        return typeof actual === "number" && typeof cond.value === "number" && actual > cond.value;
      case "lt":
        return typeof actual === "number" && typeof cond.value === "number" && actual < cond.value;
      default:
        return false;
    }
  });
}

export function buildAutomationIdempotencyKey(params: {
  ruleId: string;
  triggerEvent: string;
  entityId: string;
  eventFingerprint: string;
}): string {
  return `auto:${params.ruleId}:${params.triggerEvent}:${params.entityId}:${params.eventFingerprint}`;
}

export function shouldBlockAutomationLoop(params: {
  depth: number;
  maxDepth?: number;
  visitedRuleIds: string[];
  currentRuleId: string;
  runsInLastHour: number;
  maxRunsPerHour: number;
}): { blocked: boolean; reason?: string } {
  const maxDepth = params.maxDepth ?? 3;
  if (params.depth >= maxDepth) {
    return { blocked: true, reason: `Maximum automation depth (${maxDepth}) exceeded` };
  }
  if (params.visitedRuleIds.includes(params.currentRuleId)) {
    return { blocked: true, reason: "Cyclic automation rule execution blocked" };
  }
  if (params.runsInLastHour >= params.maxRunsPerHour) {
    return {
      blocked: true,
      reason: `Rule rate limit (${params.maxRunsPerHour}/hour) exceeded`,
    };
  }
  return { blocked: false };
}

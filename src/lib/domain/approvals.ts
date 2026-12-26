export type ApprovalMode = "single" | "sequential" | "parallel" | "conditional";

export interface ApprovalDecisionRecord {
  stepIndex: number;
  reviewerId: string;
  decision: "approved" | "rejected" | "delegated";
  reason?: string | null;
}

export interface ApprovalEvaluationInput {
  mode: ApprovalMode;
  requestedBy: string;
  reviewerIds: string[];
  currentActorId: string;
  decision: "approved" | "rejected" | "delegated";
  reason?: string | null;
  segregationOfDuties: boolean;
  existingDecisions: ApprovalDecisionRecord[];
  currentStep: number;
}

export interface ApprovalEvaluationResult {
  allowed: boolean;
  error?: string;
  nextStatus: "pending" | "approved" | "rejected";
  nextStep: number;
}

export function evaluateApprovalDecision(input: ApprovalEvaluationInput): ApprovalEvaluationResult {
  if (input.segregationOfDuties && input.currentActorId === input.requestedBy) {
    return {
      allowed: false,
      error: "Segregation of duties prevents self-approval of your own request",
      nextStatus: "pending",
      nextStep: input.currentStep,
    };
  }

  if (input.decision === "rejected" && (!input.reason || input.reason.trim().length < 3)) {
    return {
      allowed: false,
      error: "A reason is required when rejecting an approval request",
      nextStatus: "pending",
      nextStep: input.currentStep,
    };
  }

  if (!input.reviewerIds.includes(input.currentActorId)) {
    return {
      allowed: false,
      error: "You are not an assigned reviewer for this approval request",
      nextStatus: "pending",
      nextStep: input.currentStep,
    };
  }

  if (input.mode === "sequential" && input.reviewerIds[input.currentStep] !== input.currentActorId) {
    return {
      allowed: false,
      error: "This approval request is waiting on a prior sequential reviewer",
      nextStatus: "pending",
      nextStep: input.currentStep,
    };
  }

  if (input.decision === "rejected") {
    return { allowed: true, nextStatus: "rejected", nextStep: input.currentStep };
  }

  if (input.decision === "delegated") {
    return { allowed: true, nextStatus: "pending", nextStep: input.currentStep };
  }

  // Approved decision
  if (input.mode === "single") {
    return { allowed: true, nextStatus: "approved", nextStep: input.currentStep + 1 };
  }

  if (input.mode === "sequential") {
    const nextStep = input.currentStep + 1;
    const done = nextStep >= input.reviewerIds.length;
    return { allowed: true, nextStatus: done ? "approved" : "pending", nextStep };
  }

  // parallel or conditional: require all unique reviewers to approve
  const approvedSet = new Set(
    input.existingDecisions.filter((d) => d.decision === "approved").map((d) => d.reviewerId)
  );
  approvedSet.add(input.currentActorId);
  const allApproved = input.reviewerIds.every((id) => approvedSet.has(id));
  return {
    allowed: true,
    nextStatus: allApproved ? "approved" : "pending",
    nextStep: input.currentStep,
  };
}

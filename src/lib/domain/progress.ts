export type ProgressMethod = "task_based" | "weighted" | "milestone_based";

export interface ProgressTaskInput {
  id: string;
  status: "todo" | "in_progress" | "in_review" | "done" | "cancelled";
  weight?: number;
  requiresApproval?: boolean;
  approvedAt?: string | null;
}

export interface ProgressMilestoneInput {
  id: string;
  weight?: number;
  requiresApproval?: boolean;
  approvedAt?: string | null;
  completedAt?: string | null;
}

export interface ProgressResult {
  method: ProgressMethod;
  percent: number;
  applicableCount: number;
  completedCount: number;
  pendingApprovalCount: number;
  canMarkProjectComplete: boolean;
  blockers: string[];
}

export function calculateProjectProgress(params: {
  method: ProgressMethod;
  tasks: ProgressTaskInput[];
  milestones?: ProgressMilestoneInput[];
  requiresClosureApproval?: boolean;
  closureApprovedAt?: string | null;
}): ProgressResult {
  const blockers: string[] = [];
  const activeTasks = params.tasks.filter((t) => t.status !== "cancelled");

  const isTaskEffectivelyDone = (task: ProgressTaskInput) =>
    task.status === "done" && (!task.requiresApproval || Boolean(task.approvedAt));

  const pendingApprovalTasks = activeTasks.filter(
    (t) => (t.status === "done" || t.status === "in_review") && t.requiresApproval && !t.approvedAt
  );

  let percent = 0;
  let applicableCount = 0;
  let completedCount = 0;

  if (params.method === "milestone_based") {
    const milestones = params.milestones ?? [];
    applicableCount = milestones.length;
    const totalWeight = milestones.reduce((sum, m) => sum + (m.weight && m.weight > 0 ? m.weight : 1), 0);
    const doneMilestones = milestones.filter(
      (m) => Boolean(m.completedAt) && (!m.requiresApproval || Boolean(m.approvedAt))
    );
    completedCount = doneMilestones.length;
    const doneWeight = doneMilestones.reduce((sum, m) => sum + (m.weight && m.weight > 0 ? m.weight : 1), 0);
    percent = totalWeight > 0 ? Math.round((doneWeight / totalWeight) * 10000) / 100 : 0;
  } else if (params.method === "weighted") {
    applicableCount = activeTasks.length;
    const totalWeight = activeTasks.reduce((sum, t) => sum + (t.weight && t.weight > 0 ? t.weight : 1), 0);
    const doneTasks = activeTasks.filter(isTaskEffectivelyDone);
    completedCount = doneTasks.length;
    const doneWeight = doneTasks.reduce((sum, t) => sum + (t.weight && t.weight > 0 ? t.weight : 1), 0);
    percent = totalWeight > 0 ? Math.round((doneWeight / totalWeight) * 10000) / 100 : 0;
  } else {
    applicableCount = activeTasks.length;
    const doneTasks = activeTasks.filter(isTaskEffectivelyDone);
    completedCount = doneTasks.length;
    percent = applicableCount > 0 ? Math.round((completedCount / applicableCount) * 10000) / 100 : 0;
  }

  if (pendingApprovalTasks.length > 0) {
    blockers.push(`${pendingApprovalTasks.length} task(s) awaiting required approval`);
  }

  const closureApproved = !params.requiresClosureApproval || Boolean(params.closureApprovedAt);
  if (!closureApproved && percent === 100) {
    blockers.push("Mandatory project closure approval is outstanding");
  }

  const canMarkProjectComplete =
    applicableCount > 0 &&
    percent === 100 &&
    pendingApprovalTasks.length === 0 &&
    closureApproved;

  return {
    method: params.method,
    percent,
    applicableCount,
    completedCount,
    pendingApprovalCount: pendingApprovalTasks.length,
    canMarkProjectComplete,
    blockers,
  };
}

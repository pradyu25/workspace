export interface TaskNode {
  id: string;
  durationDays: number;
  startDate?: string | null;
  endDate?: string | null;
}

export interface DependencyEdge {
  predecessorTaskId: string;
  successorTaskId: string;
  lagDays?: number;
}

export function wouldCreateCycle(
  edges: DependencyEdge[],
  newEdge: DependencyEdge
): boolean {
  if (newEdge.predecessorTaskId === newEdge.successorTaskId) return true;

  const adj = new Map<string, string[]>();
  for (const edge of edges) {
    const list = adj.get(edge.predecessorTaskId) ?? [];
    list.push(edge.successorTaskId);
    adj.set(edge.predecessorTaskId, list);
  }
  const existingSucc = adj.get(newEdge.predecessorTaskId) ?? [];
  existingSucc.push(newEdge.successorTaskId);
  adj.set(newEdge.predecessorTaskId, existingSucc);

  // DFS from successor looking for predecessor
  const visited = new Set<string>();
  const stack = [newEdge.successorTaskId];
  while (stack.length > 0) {
    const node = stack.pop()!;
    if (node === newEdge.predecessorTaskId) return true;
    if (visited.has(node)) continue;
    visited.add(node);
    for (const next of adj.get(node) ?? []) {
      stack.push(next);
    }
  }
  return false;
}

export interface CriticalPathResult {
  topologicalOrder: string[];
  criticalTaskIds: string[];
  projectDurationDays: number;
  schedule: Record<
    string,
    {
      earliestStart: number;
      earliestFinish: number;
      latestStart: number;
      latestFinish: number;
      slack: number;
      isCritical: boolean;
    }
  >;
}

export function computeCriticalPath(
  nodes: TaskNode[],
  edges: DependencyEdge[]
): CriticalPathResult {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const inDegree = new Map<string, number>();
  const successors = new Map<string, DependencyEdge[]>();
  const predecessors = new Map<string, DependencyEdge[]>();

  for (const node of nodes) {
    inDegree.set(node.id, 0);
    successors.set(node.id, []);
    predecessors.set(node.id, []);
  }

  for (const edge of edges) {
    if (!nodeMap.has(edge.predecessorTaskId) || !nodeMap.has(edge.successorTaskId)) continue;
    successors.get(edge.predecessorTaskId)!.push(edge);
    predecessors.get(edge.successorTaskId)!.push(edge);
    inDegree.set(edge.successorTaskId, (inDegree.get(edge.successorTaskId) ?? 0) + 1);
  }

  const queue: string[] = [];
  for (const [id, deg] of inDegree.entries()) {
    if (deg === 0) queue.push(id);
  }

  const topologicalOrder: string[] = [];
  while (queue.length > 0) {
    const current = queue.shift()!;
    topologicalOrder.push(current);
    for (const edge of successors.get(current) ?? []) {
      const nextDeg = (inDegree.get(edge.successorTaskId) ?? 1) - 1;
      inDegree.set(edge.successorTaskId, nextDeg);
      if (nextDeg === 0) queue.push(edge.successorTaskId);
    }
  }

  if (topologicalOrder.length !== nodes.length) {
    throw new Error("Circular dependency detected while computing critical path");
  }

  const es = new Map<string, number>();
  const ef = new Map<string, number>();
  for (const id of topologicalOrder) {
    const preds = predecessors.get(id) ?? [];
    const earliestStart = preds.reduce((max, e) => {
      const predFinish = ef.get(e.predecessorTaskId) ?? 0;
      return Math.max(max, predFinish + (e.lagDays ?? 0));
    }, 0);
    const dur = Math.max(0, nodeMap.get(id)?.durationDays ?? 0);
    es.set(id, earliestStart);
    ef.set(id, earliestStart + dur);
  }

  const projectDurationDays = topologicalOrder.reduce((max, id) => Math.max(max, ef.get(id) ?? 0), 0);

  const ls = new Map<string, number>();
  const lf = new Map<string, number>();
  for (const id of [...topologicalOrder].reverse()) {
    const succs = successors.get(id) ?? [];
    const latestFinish = succs.reduce((min, e) => {
      const succStart = ls.get(e.successorTaskId) ?? projectDurationDays;
      return Math.min(min, succStart - (e.lagDays ?? 0));
    }, projectDurationDays);
    const dur = Math.max(0, nodeMap.get(id)?.durationDays ?? 0);
    lf.set(id, latestFinish);
    ls.set(id, latestFinish - dur);
  }

  const schedule: CriticalPathResult["schedule"] = {};
  const criticalTaskIds: string[] = [];
  for (const id of topologicalOrder) {
    const earliestStart = es.get(id) ?? 0;
    const earliestFinish = ef.get(id) ?? 0;
    const latestStart = ls.get(id) ?? 0;
    const latestFinish = lf.get(id) ?? 0;
    const slack = latestStart - earliestStart;
    const isCritical = slack === 0 && projectDurationDays > 0;
    if (isCritical) criticalTaskIds.push(id);
    schedule[id] = { earliestStart, earliestFinish, latestStart, latestFinish, slack, isCritical };
  }

  return { topologicalOrder, criticalTaskIds, projectDurationDays, schedule };
}

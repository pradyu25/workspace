"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  PageHeader,
  ScheduleHealthBadge,
  SkeletonGrid,
} from "@/components/ui/primitives";
import type { ScheduleHealth } from "@/lib/domain/deadlines";

interface TaskRow {
  id: string;
  project_id: string;
  project_name: string;
  title: string;
  status: string;
  priority: string;
  due_date: string | null;
  blocked_reason: string | null;
  schedule: { health: ScheduleHealth; isOverdue: boolean };
}

interface NotificationRow {
  id: string;
  title: string;
  body: string | null;
  category: string;
  read_at: string | null;
  created_at: string;
}

export default function MyWorkPage() {
  const [tasks, setTasks] = useState<TaskRow[]>([]);
  const [notifications, setNotifications] = useState<NotificationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<"all" | "overdue" | "due_today" | "blocked">("all");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const [tasksRes, notifRes] = await Promise.all([
        fetch("/api/tasks"),
        fetch("/api/notifications"),
      ]);
      const tasksBody = await tasksRes.json();
      if (!tasksRes.ok) throw new Error(tasksBody.error ?? "Unable to load tasks");
      setTasks(tasksBody.data ?? []);
      if (notifRes.ok) {
        const notifBody = await notifRes.json();
        setNotifications(notifBody.data?.notifications ?? []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load personal work");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    Promise.all([fetch("/api/tasks"), fetch("/api/notifications")])
      .then(async ([tasksRes, notifRes]) => {
        const tasksBody = await tasksRes.json();
        if (!active) return;
        if (!tasksRes.ok) throw new Error(tasksBody.error ?? "Unable to load tasks");
        setTasks(tasksBody.data ?? []);
        if (notifRes.ok) {
          const notifBody = await notifRes.json();
          if (active) setNotifications(notifBody.data?.notifications ?? []);
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Unable to load personal work");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  async function markAllRead() {
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markAll: true }),
    });
    void load();
  }

  const filteredTasks = tasks.filter((t) => {
    if (filter === "overdue") return t.schedule?.health === "overdue";
    if (filter === "due_today") return t.schedule?.health === "due_today";
    if (filter === "blocked") return t.schedule?.health === "blocked";
    return true;
  });

  return (
    <div>
      <PageHeader
        eyebrow="Personal Workspace"
        title="My Work"
        description="Your assignments, due-today focus list, overdue items, blocked tasks, and notification inbox."
      />
      {error && <ErrorBanner message={error} onRetry={load} />}

      {loading ? (
        <SkeletonGrid count={4} />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.5fr_1fr]">
          <Card className="p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[var(--text-main)]">Assigned Tasks</h2>
              <div className="flex flex-wrap gap-1.5">
                {(["all", "due_today", "overdue", "blocked"] as const).map((key) => (
                  <Button
                    key={key}
                    size="sm"
                    variant={filter === key ? "primary" : "secondary"}
                    onClick={() => setFilter(key)}
                  >
                    {key.replace("_", " ")}
                  </Button>
                ))}
              </div>
            </div>
            {filteredTasks.length === 0 ? (
              <EmptyState
                icon={<CheckCircle2 className="h-6 w-6" />}
                title="No matching tasks"
                description="Tasks matching your active filter will appear here once created inside a project."
              />
            ) : (
              <ul className="divide-y divide-[var(--border-default)]">
                {filteredTasks.map((t) => (
                  <li key={t.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <Link href={`/projects/${t.project_id}`} className="text-sm font-medium text-[var(--text-main)] hover:text-[var(--primary)]">
                        {t.title}
                      </Link>
                      <p className="text-xs text-[var(--text-subtle)]">{t.project_name}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge tone="neutral">{t.priority}</Badge>
                      {t.schedule?.health && <ScheduleHealthBadge health={t.schedule.health} />}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[var(--text-main)]">Inbox</h2>
              {notifications.some((n) => !n.read_at) && (
                <Button size="sm" variant="ghost" onClick={markAllRead}>
                  Mark all read
                </Button>
              )}
            </div>
            {notifications.length === 0 ? (
              <p className="py-10 text-center text-sm text-[var(--text-muted)]">No notifications yet.</p>
            ) : (
              <ul className="space-y-2.5">
                {notifications.map((n) => (
                  <li
                    key={n.id}
                    className={`rounded-lg border p-3 text-sm ${
                      n.read_at
                        ? "border-[var(--border-default)] bg-[var(--bg-surface)]"
                        : "border-[var(--primary)]/40 bg-[var(--primary-soft)]/50"
                    }`}
                  >
                    <p className="font-medium text-[var(--text-main)]">{n.title}</p>
                    {n.body && <p className="mt-0.5 text-xs text-[var(--text-muted)]">{n.body}</p>}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}

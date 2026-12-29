"use client";

import { FormEvent, useEffect, useState } from "react";
import { CheckSquare, MessageSquare, Plus, Send, Square, Trash2 } from "lucide-react";
import { Button, Input, Textarea } from "@/components/ui/primitives";
import { useToast } from "@/components/providers";

interface ChecklistItem {
  id: string;
  title: string;
  is_completed: boolean;
}

interface TaskComment {
  id: string;
  author_name: string | null;
  body: string;
  created_at: string;
}

export function TaskInspectorExtras({ taskId }: { taskId: string }) {
  const { notify } = useToast();
  const [checklist, setChecklist] = useState<ChecklistItem[]>([]);
  const [comments, setComments] = useState<TaskComment[]>([]);
  const [newItem, setNewItem] = useState("");
  const [newComment, setNewComment] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch(`/api/tasks/${taskId}/checklists`),
      fetch(`/api/tasks/${taskId}/comments`),
    ])
      .then(async ([clRes, cmRes]) => {
        if (!active) return;
        if (clRes.ok) setChecklist((await clRes.json()).data ?? []);
        if (cmRes.ok) setComments((await cmRes.json()).data ?? []);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [taskId]);

  async function addChecklistItem(e: FormEvent) {
    e.preventDefault();
    if (!newItem.trim()) return;
    const res = await fetch(`/api/tasks/${taskId}/checklists`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: newItem.trim() }),
    });
    const body = await res.json();
    if (!res.ok) return notify("Could not add item", body.error, "error");
    setChecklist((prev) => [...prev, body.data]);
    setNewItem("");
  }

  async function toggleChecklist(item: ChecklistItem) {
    const next = !item.is_completed;
    setChecklist((prev) => prev.map((c) => (c.id === item.id ? { ...c, is_completed: next } : c)));
    const res = await fetch(`/api/tasks/${taskId}/checklists`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ itemId: item.id, isCompleted: next }),
    });
    if (!res.ok) {
      setChecklist((prev) => prev.map((c) => (c.id === item.id ? { ...c, is_completed: item.is_completed } : c)));
      notify("Update failed", undefined, "error");
    }
  }

  async function deleteChecklist(itemId: string) {
    const res = await fetch(`/api/tasks/${taskId}/checklists?itemId=${encodeURIComponent(itemId)}`, {
      method: "DELETE",
    });
    if (res.ok) setChecklist((prev) => prev.filter((c) => c.id !== itemId));
  }

  async function addComment(e: FormEvent) {
    e.preventDefault();
    if (!newComment.trim()) return;
    const res = await fetch(`/api/tasks/${taskId}/comments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body: newComment.trim() }),
    });
    const body = await res.json();
    if (!res.ok) return notify("Could not post comment", body.error, "error");
    setComments((prev) => [...prev, body.data]);
    setNewComment("");
  }

  if (loading) {
    return (
      <div className="space-y-2 border-t border-[var(--border-default)] pt-4">
        <div className="h-8 animate-pulse rounded bg-[var(--bg-subtle)]" />
        <div className="h-12 animate-pulse rounded bg-[var(--bg-subtle)]" />
      </div>
    );
  }

  const doneCount = checklist.filter((c) => c.is_completed).length;

  return (
    <div className="space-y-6 border-t border-[var(--border-default)] pt-4">
      <div>
        <div className="mb-2 flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
          <span>Subtasks & Checklist</span>
          <span className="font-mono tabular-nums">
            {doneCount} / {checklist.length}
          </span>
        </div>
        <ul className="space-y-1.5">
          {checklist.map((item) => (
            <li key={item.id} className="flex items-center justify-between gap-2 rounded-lg bg-[var(--bg-subtle)]/40 px-2.5 py-1.5 text-xs">
              <button
                type="button"
                onClick={() => void toggleChecklist(item)}
                className="flex min-w-0 flex-1 items-center gap-2 text-left"
              >
                {item.is_completed ? (
                  <CheckSquare className="h-3.5 w-3.5 shrink-0 text-[var(--success)]" />
                ) : (
                  <Square className="h-3.5 w-3.5 shrink-0 text-[var(--text-subtle)]" />
                )}
                <span className={item.is_completed ? "truncate line-through text-[var(--text-subtle)]" : "truncate text-[var(--text-main)]"}>
                  {item.title}
                </span>
              </button>
              <button
                type="button"
                aria-label="Remove checklist item"
                onClick={() => void deleteChecklist(item.id)}
                className="rounded p-1 text-[var(--text-subtle)] hover:text-[var(--danger)]"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </li>
          ))}
        </ul>
        <form onSubmit={addChecklistItem} className="mt-2 flex gap-2">
          <Input
            value={newItem}
            onChange={(e) => setNewItem(e.target.value)}
            placeholder="Add subtask..."
            className="h-8.5 text-xs"
          />
          <Button type="submit" size="sm" variant="secondary">
            <Plus className="h-3.5 w-3.5" />
          </Button>
        </form>
      </div>

      <div>
        <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
          <MessageSquare className="h-3.5 w-3.5" />
          <span>Discussion ({comments.length})</span>
        </div>
        <div className="max-h-52 space-y-2 overflow-y-auto">
          {comments.length === 0 ? (
            <p className="py-3 text-xs text-[var(--text-subtle)]">No comments yet.</p>
          ) : (
            comments.map((c) => (
              <div key={c.id} className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-subtle)]/30 p-2.5 text-xs">
                <div className="flex items-center justify-between text-[var(--text-subtle)]">
                  <span className="font-semibold text-[var(--text-main)]">{c.author_name ?? "Member"}</span>
                  <span className="font-mono text-[10px]">{new Date(c.created_at).toLocaleDateString()}</span>
                </div>
                <p className="mt-1 whitespace-pre-wrap text-[var(--text-main)]">{c.body}</p>
              </div>
            ))
          )}
        </div>
        <form onSubmit={addComment} className="mt-2 space-y-2">
          <Textarea
            rows={2}
            value={newComment}
            onChange={(e) => setNewComment(e.target.value)}
            placeholder="Write a comment..."
            className="text-xs"
          />
          <Button type="submit" size="sm" disabled={!newComment.trim()}>
            <Send className="h-3 w-3" />
            Post comment
          </Button>
        </form>
      </div>
    </div>
  );
}

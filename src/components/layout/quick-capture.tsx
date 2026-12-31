"use client";

import { FormEvent, useState } from "react";
import { CheckSquare, FileText, Zap } from "lucide-react";
import { Button, Input, Modal, Select, Textarea } from "@/components/ui/primitives";
import { useToast } from "@/components/providers";
import { playUiSound } from "@/lib/ui/sound";

interface QuickCaptureProps {
  open: boolean;
  onClose: () => void;
}

export function QuickCaptureModal({ open, onClose }: QuickCaptureProps) {
  const { notify } = useToast();
  const [mode, setMode] = useState<"task" | "note">("task");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [priority, setPriority] = useState<"low" | "medium" | "high" | "urgent">("medium");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setBusy(true);
    try {
      if (mode === "task") {
        const res = await fetch("/api/tasks", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: title.trim(),
            description: body.trim() || undefined,
            priority,
            isDaily: true,
          }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error ?? "Could not create task");
        playUiSound("success");
        notify("Task captured", `"${title.trim()}" added to My Work.`, "success");
      } else {
        const res = await fetch("/api/documents", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: title.trim(),
            content: body.trim() ? `<p>${body.trim()}</p>` : "<p></p>",
            category: "Note",
            visibility: "team",
          }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error ?? "Could not save note");
        playUiSound("success");
        notify("Note saved", `"${title.trim()}" saved to Documents.`, "success");
      }
      setTitle("");
      setBody("");
      onClose();
    } catch (err) {
      notify("Quick capture failed", err instanceof Error ? err.message : "Error", "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Quick Capture"
      description="Capture a task or note instantly from anywhere (Ctrl/Cmd + J)."
      maxWidth="max-w-lg"
    >
      <div className="mb-4 flex gap-2">
        <button
          type="button"
          onClick={() => setMode("task")}
          className={`flex flex-1 items-center justify-center gap-2 rounded-lg border py-2 text-xs font-semibold transition-colors ${
            mode === "task"
              ? "border-[var(--border-chrome)] bg-[var(--primary-soft)] text-[var(--primary-ink)]"
              : "border-[var(--border-default)] text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
          }`}
        >
          <CheckSquare className="h-3.5 w-3.5" /> Task
        </button>
        <button
          type="button"
          onClick={() => setMode("note")}
          className={`flex flex-1 items-center justify-center gap-2 rounded-lg border py-2 text-xs font-semibold transition-colors ${
            mode === "note"
              ? "border-[var(--border-chrome)] bg-[var(--primary-soft)] text-[var(--primary-ink)]"
              : "border-[var(--border-default)] text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
          }`}
        >
          <FileText className="h-3.5 w-3.5" /> Note / Doc
        </button>
      </div>

      <form onSubmit={submit} className="space-y-3">
        <Input
          autoFocus
          required
          placeholder={mode === "task" ? "What needs to get done?" : "Note title..."}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <Textarea
          rows={3}
          placeholder="Optional details, links, or #project code..."
          value={body}
          onChange={(e) => setBody(e.target.value)}
        />
        {mode === "task" && (
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-[var(--text-subtle)]">Priority</span>
            <Select
              value={priority}
              onChange={(e) => setPriority(e.target.value as "low" | "medium" | "high" | "urgent")}
              className="h-8 w-36 text-xs"
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </Select>
          </div>
        )}
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" size="sm" disabled={busy}>
            <Zap className="h-3.5 w-3.5" />
            {busy ? "Saving..." : mode === "task" ? "Capture task" : "Save note"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

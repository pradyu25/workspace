"use client";

import { FormEvent, useEffect, useState } from "react";
import { FileText, Plus, Search, Trash2 } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  Input,
  Modal,
  PageHeader,
  Select,
} from "@/components/ui/primitives";
import { DocEditor } from "@/components/editor/doc-editor";
import { useToast } from "@/components/providers";

interface DocRow {
  id: string;
  title: string;
  category: string;
  version: number;
  updated_at: string;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export default function DocumentsPage() {
  const { notify } = useToast();
  const [docs, setDocs] = useState<DocRow[]>([]);
  const [filter, setFilter] = useState("");
  const [loadingList, setLoadingList] = useState(true);
  const [loadingDoc, setLoadingDoc] = useState(false);
  const [activeId, setActiveId] = useState<string>("");
  const [activeTitle, setActiveTitle] = useState<string>("");
  const [activeVersion, setActiveVersion] = useState<number>(1);
  const [activeHtml, setActiveHtml] = useState<string>("<p></p>");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("project_doc");

  async function loadDocs() {
    setError("");
    try {
      const res = await fetch("/api/documents");
      const body = await res.json();
      if (!res.ok) setError(body.error ?? "Unable to load documents");
      else setDocs(body.data ?? []);
    } catch {
      setError("Unable to load documents");
    } finally {
      setLoadingList(false);
    }
  }

  useEffect(() => {
    let active = true;
    fetch("/api/documents")
      .then(async (res) => {
        const body = await res.json();
        if (!active) return;
        if (!res.ok) setError(body.error ?? "Unable to load documents");
        else setDocs(body.data ?? []);
      })
      .catch(() => {
        if (active) setError("Unable to load documents");
      })
      .finally(() => {
        if (active) setLoadingList(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function openDoc(id: string) {
    if (loadingDoc) return;
    setLoadingDoc(true);
    try {
      const res = await fetch(`/api/documents/${id}`);
      const body = await res.json();
      if (!res.ok || !body.data?.document) {
        notify("Unable to open document", body.error ?? "Please try again.", "error");
        return;
      }
      // Only switch activeId AFTER fetch succeeds to prevent cross-document overwrite.
      const doc = body.data.document;
      setActiveId(doc.id);
      setActiveTitle(doc.title);
      setActiveVersion(Number(doc.version ?? 1));
      setActiveHtml(doc.content_html || "<p></p>");
    } catch {
      notify("Network error", "Could not load document contents.", "error");
    } finally {
      setLoadingDoc(false);
    }
  }

  async function createDoc(e: FormEvent) {
    e.preventDefault();
    if (creating) return;
    setCreating(true);
    try {
      const trimmed = title.trim();
      const res = await fetch("/api/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: trimmed,
          category,
          contentHtml: `<h1>${escapeHtml(trimmed)}</h1><p></p>`,
          contentText: trimmed,
        }),
      });
      const body = await res.json();
      if (!res.ok) {
        notify("Create failed", body.error ?? "Unable to create document", "error");
        return;
      }
      setOpen(false);
      setTitle("");
      await loadDocs();
      await openDoc(body.data.id);
    } finally {
      setCreating(false);
    }
  }

  async function saveDoc(payload: { html: string; text: string; yjsUpdateBase64: string }) {
    if (!activeId) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/documents/${activeId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contentHtml: payload.html,
          contentText: payload.text,
          yjsUpdateBase64: payload.yjsUpdateBase64,
          version: activeVersion,
        }),
      });
      const body = await res.json();
      if (!res.ok) {
        notify("Save failed", body.error ?? "Unable to save document", "error");
        throw new Error(body.error ?? "Save failed");
      }
      setActiveVersion(Number(body.data?.version ?? activeVersion + 1));
      notify("Document saved", `Saved version v${body.data?.version ?? activeVersion + 1}`, "success");
      void loadDocs();
    } finally {
      setSaving(false);
    }
  }

  async function archiveActiveDoc() {
    if (!activeId || archiving) return;
    setArchiving(true);
    try {
      const res = await fetch(`/api/documents/${activeId}`, { method: "DELETE" });
      const body = await res.json();
      if (!res.ok) {
        notify("Archive failed", body.error ?? "Unable to archive document", "error");
        return;
      }
      notify("Document archived", activeTitle, "success");
      setArchiveOpen(false);
      setActiveId("");
      setActiveTitle("");
      setActiveVersion(1);
      setActiveHtml("<p></p>");
      void loadDocs();
    } finally {
      setArchiving(false);
    }
  }

  const visibleDocs = docs.filter((d) =>
    !filter.trim() || d.title.toLowerCase().includes(filter.toLowerCase())
  );

  return (
    <div>
      <PageHeader
        eyebrow="Knowledge Base"
        title="Documents"
        description="Structured rich-text docs with version history snapshots, optimistic concurrency, and sanitized storage."
        actions={
          <Button size="sm" onClick={() => setOpen(true)}>
            <Plus className="h-3.5 w-3.5" />
            New document
          </Button>
        }
      />
      {error && <ErrorBanner message={error} onRetry={loadDocs} />}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[270px_1fr]">
        <Card className="flex flex-col p-3">
          <div className="relative mb-3">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-subtle)]" />
            <Input
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Filter docs..."
              aria-label="Filter documents"
              className="h-8.5 pl-8 text-xs"
            />
          </div>
          <p className="mb-1.5 px-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-subtle)]">
            Library
          </p>
          {loadingList ? (
            <div className="space-y-1.5 p-1">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-9 animate-pulse rounded-lg bg-[var(--bg-subtle)]" />
              ))}
            </div>
          ) : visibleDocs.length === 0 ? (
            <p className="px-2 py-6 text-center text-xs text-[var(--text-muted)]">
              {docs.length === 0 ? "No documents created yet." : "No matching documents."}
            </p>
          ) : (
            <div className="space-y-1">
              {visibleDocs.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => void openDoc(d.id)}
                  className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition-colors ${
                    activeId === d.id
                      ? "bg-[var(--primary-soft)] font-medium text-[var(--primary-ink)]"
                      : "text-[var(--text-main)] hover:bg-[var(--bg-subtle)]"
                  }`}
                >
                  <span className="truncate">{d.title}</span>
                  <Badge tone="neutral">v{d.version}</Badge>
                </button>
              ))}
            </div>
          )}
        </Card>

        <div>
          {loadingDoc ? (
            <div className="h-96 animate-pulse rounded-xl border border-[var(--border-default)] bg-[var(--bg-subtle)]" />
          ) : !activeId ? (
            <Card>
              <EmptyState
                icon={<FileText className="h-5 w-5" />}
                title="Select or create a document"
                description="Write project specs, meeting minutes, or team handbooks with versioned saves."
                action={<Button onClick={() => setOpen(true)}>Create document</Button>}
              />
            </Card>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                <h2 className="truncate text-lg font-semibold tracking-[-0.015em] text-[var(--text-main)]">
                  {activeTitle}
                </h2>
                <div className="flex items-center gap-2">
                  <Badge tone="neutral">Version v{activeVersion}</Badge>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={archiving}
                    onClick={() => setArchiveOpen(true)}
                    className="text-[var(--danger)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Archive
                  </Button>
                </div>
              </div>
              <DocEditor initialHtml={activeHtml} onSave={saveDoc} saving={saving} />
            </div>
          )}
        </div>
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Create document">
        <form onSubmit={createDoc} className="space-y-4">
          <div>
            <label htmlFor="doc-title" className="block text-xs font-medium">Title</label>
            <Input id="doc-title" required value={title} onChange={(e) => setTitle(e.target.value)} className="mt-1.5" />
          </div>
          <div>
            <label htmlFor="doc-cat" className="block text-xs font-medium">Category</label>
            <Select id="doc-cat" value={category} onChange={(e) => setCategory(e.target.value)} className="mt-1.5">
              <option value="project_doc">Project Document</option>
              <option value="meeting_minutes">Meeting Minutes</option>
              <option value="knowledge_base">Knowledge Base Article</option>
              <option value="note">Shared Note</option>
              <option value="template">Template</option>
            </Select>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={creating}>{creating ? "Creating..." : "Create"}</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={archiveOpen}
        title={`Archive "${activeTitle}"?`}
        description="This hides the document from the active library while preserving its database history."
        confirmLabel={archiving ? "Archiving..." : "Archive document"}
        danger
        onCancel={() => setArchiveOpen(false)}
        onConfirm={archiveActiveDoc}
      />
    </div>
  );
}

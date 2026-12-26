"use client";

import { FormEvent, useEffect, useState } from "react";
import { FileText, Plus } from "lucide-react";
import { Badge, Button, Card, EmptyState, ErrorBanner, Input, Modal, PageHeader, Select } from "@/components/ui/primitives";
import { DocEditor } from "@/components/editor/doc-editor";
import { useToast } from "@/components/providers";

interface DocRow {
  id: string;
  title: string;
  category: string;
  version: number;
  updated_at: string;
}

export default function DocumentsPage() {
  const { notify } = useToast();
  const [docs, setDocs] = useState<DocRow[]>([]);
  const [activeId, setActiveId] = useState<string>("");
  const [activeHtml, setActiveHtml] = useState<string>("<p>Start writing...</p>");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("project_doc");

  async function loadDocs() {
    setError("");
    const res = await fetch("/api/documents");
    const body = await res.json();
    if (!res.ok) setError(body.error ?? "Unable to load documents");
    else setDocs(body.data ?? []);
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
      .catch(() => { if (active) setError("Unable to load documents"); });
    return () => { active = false; };
  }, []);

  async function openDoc(id: string) {
    setActiveId(id);
    const res = await fetch(`/api/documents/${id}`);
    const body = await res.json();
    if (res.ok && body.data?.document) {
      setActiveHtml(body.data.document.content_html || "<p></p>");
    }
  }

  async function createDoc(e: FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/documents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, category, contentHtml: `<p>${title}</p>`, contentText: title }),
    });
    const body = await res.json();
    if (!res.ok) return notify("Create failed", body.error, "error");
    setOpen(false);
    setTitle("");
    await loadDocs();
    void openDoc(body.data.id);
  }

  async function saveDoc(payload: { html: string; text: string; yjsUpdateBase64: string }) {
    if (!activeId) return;
    setSaving(true);
    const res = await fetch(`/api/documents/${activeId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contentHtml: payload.html,
        contentText: payload.text,
        yjsUpdateBase64: payload.yjsUpdateBase64,
      }),
    });
    setSaving(false);
    if (!res.ok) return notify("Save failed", "Unable to persist document snapshot", "error");
    notify("Document saved", "Version snapshot persisted with Yjs CRDT state", "success");
    void loadDocs();
  }

  return (
    <div>
      <PageHeader
        eyebrow="Knowledge Base"
        title="Collaborative Documents"
        description="Open-source Tiptap rich-text editor with Yjs CRDT update persistence and XSS sanitization."
        actions={
          <Button size="sm" onClick={() => setOpen(true)}>
            <Plus className="h-3.5 w-3.5" />
            New document
          </Button>
        }
      />
      {error && <ErrorBanner message={error} onRetry={loadDocs} />}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[260px_1fr]">
        <Card className="p-3">
          <p className="mb-2 px-2 text-xs font-semibold uppercase text-[var(--text-subtle)]">Library</p>
          {docs.length === 0 ? (
            <p className="px-2 py-4 text-xs text-[var(--text-muted)]">No documents created yet.</p>
          ) : (
            <div className="space-y-1">
              {docs.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => openDoc(d.id)}
                  className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-sm ${
                    activeId === d.id
                      ? "bg-[var(--primary-soft)] font-semibold text-[var(--primary)]"
                      : "hover:bg-[var(--bg-subtle)]"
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
          {!activeId ? (
            <Card>
              <EmptyState
                icon={<FileText className="h-6 w-6" />}
                title="Select or create a document"
                description="Write project specs, meeting minutes, or knowledge base articles with collaborative persistence."
                action={<Button onClick={() => setOpen(true)}>Create document</Button>}
              />
            </Card>
          ) : (
            <DocEditor initialHtml={activeHtml} onSave={saveDoc} saving={saving} />
          )}
        </div>
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Create document">
        <form onSubmit={createDoc} className="space-y-4">
          <div>
            <label htmlFor="doc-title" className="block text-sm font-medium">Title</label>
            <Input id="doc-title" required value={title} onChange={(e) => setTitle(e.target.value)} className="mt-1" />
          </div>
          <div>
            <label htmlFor="doc-cat" className="block text-sm font-medium">Category</label>
            <Select id="doc-cat" value={category} onChange={(e) => setCategory(e.target.value)} className="mt-1">
              <option value="project_doc">Project Document</option>
              <option value="meeting_minutes">Meeting Minutes</option>
              <option value="knowledge_base">Knowledge Base Article</option>
              <option value="note">Shared Note</option>
              <option value="template">Template</option>
            </Select>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit">Create</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import {
  Download,
  Eye,
  FolderPlus,
  HardDrive,
  History,
  Link2,
  ShieldAlert,
  Trash2,
  Upload,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Input,
  Modal,
  PageHeader,
  Select,
  SlideOverDrawer,
} from "@/components/ui/primitives";
import { formatBytes } from "@/lib/utils";
import { useToast } from "@/components/providers";

interface FileRow {
  id: string;
  folder_id: string | null;
  name: string;
  mime_type: string;
  size_bytes: number;
  current_version: number;
  scan_status: string;
  updated_at: string;
}

interface FolderRow {
  id: string;
  name: string;
}

interface FileVersionRow {
  id: string;
  version_number: number;
  size_bytes: number;
  mime_type: string;
  uploaded_by_name: string | null;
  created_at: string;
}

export default function FilesPage() {
  const { notify } = useToast();
  const [files, setFiles] = useState<FileRow[]>([]);
  const [folders, setFolders] = useState<FolderRow[]>([]);
  const [activeFolderId, setActiveFolderId] = useState<string>("all");
  const [quota, setQuota] = useState<{ storage_quota_bytes: number; storage_used_bytes: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [uploadOpen, setUploadOpen] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadFolderId, setUploadFolderId] = useState("");
  const [uploading, setUploading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const [folderOpen, setFolderOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");

  const [preview, setPreview] = useState<{ name: string; mime: string; url: string } | null>(null);
  const [versionsDrawer, setVersionsDrawer] = useState<{ fileName: string; versions: FileVersionRow[] } | null>(null);
  const [shareTarget, setShareTarget] = useState<FileRow | null>(null);
  const [shareHours, setShareHours] = useState("72");
  const [shareMaxDownloads, setShareMaxDownloads] = useState("10");
  const [generatedShareUrl, setGeneratedShareUrl] = useState("");

  async function load(folderFilter = activeFolderId) {
    setError("");
    try {
      const qs = folderFilter !== "all" ? `?folderId=${encodeURIComponent(folderFilter)}` : "";
      const res = await fetch(`/api/files${qs}`);
      const body = await res.json();
      if (!res.ok) setError(body.error ?? "Unable to load files");
      else {
        setFiles(body.data?.files ?? []);
        setFolders(body.data?.folders ?? []);
        setQuota(body.data?.quota ?? null);
      }
    } catch {
      setError("Unable to load files");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    const qs = activeFolderId !== "all" ? `?folderId=${encodeURIComponent(activeFolderId)}` : "";
    fetch(`/api/files${qs}`)
      .then(async (res) => {
        const body = await res.json();
        if (!active) return;
        if (!res.ok) setError(body.error ?? "Unable to load files");
        else {
          setFiles(body.data?.files ?? []);
          setFolders(body.data?.folders ?? []);
          setQuota(body.data?.quota ?? null);
        }
      })
      .catch(() => {
        if (active) setError("Unable to load files");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeFolderId]);

  async function requestDownload(id: string, inline = false, meta?: FileRow) {
    try {
      const res = await fetch(`/api/files/${id}/download${inline ? "?inline=true" : ""}`);
      const body = await res.json();
      if (!res.ok) return notify("Blocked by policy", body.error, "error");
      if (inline && meta) {
        setPreview({ name: meta.name, mime: meta.mime_type, url: body.data.downloadUrl });
      } else {
        window.open(body.data.downloadUrl, "_blank", "noopener,noreferrer");
      }
    } catch {
      notify("Download failed", "Unable to generate download link.", "error");
    }
  }

  async function createFolder(e: FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/files/folders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newFolderName.trim() }),
    });
    const body = await res.json();
    if (!res.ok) return notify("Folder failed", body.error, "error");
    setNewFolderName("");
    setFolderOpen(false);
    notify("Folder created", undefined, "success");
    void load();
  }

  async function deleteFile(id: string) {
    const res = await fetch(`/api/files/${id}`, { method: "DELETE" });
    const body = await res.json();
    if (!res.ok) return notify("Delete failed", body.error, "error");
    notify("File deleted", "Quota updated.", "success");
    void load();
  }

  async function openVersions(f: FileRow) {
    const res = await fetch(`/api/files/${f.id}/versions`);
    const body = await res.json();
    if (!res.ok) return notify("Could not load versions", body.error, "error");
    setVersionsDrawer({ fileName: f.name, versions: body.data?.versions ?? [] });
  }

  async function createShareLink(e: FormEvent) {
    e.preventDefault();
    if (!shareTarget) return;
    const res = await fetch(`/api/files/${shareTarget.id}/share`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        expiresInHours: Number(shareHours) || 72,
        maxDownloads: Number(shareMaxDownloads) || null,
      }),
    });
    const body = await res.json();
    if (!res.ok) return notify("Could not create link", body.error, "error");
    setGeneratedShareUrl(body.data?.shareUrl ?? "");
  }

  async function handleUpload() {
    if (!selectedFile || uploading) return;
    setUploading(true);
    try {
      const intentRes = await fetch("/api/files/upload-intent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileName: selectedFile.name,
          mimeType: selectedFile.type || "application/octet-stream",
          sizeBytes: selectedFile.size,
          folderId: uploadFolderId || null,
        }),
      });
      const intentBody = await intentRes.json();
      if (!intentRes.ok) return notify("Upload rejected", intentBody.error, "error");
      const signedUrl: string | null = intentBody.data?.signedUploadUrl ?? null;
      const intentId: string = intentBody.data?.intent?.id;
      if (!signedUrl) {
        return notify("Storage not connected", "Private object storage is not configured yet.", "error");
      }
      const putRes = await fetch(signedUrl, {
        method: "PUT",
        headers: { "Content-Type": selectedFile.type || "application/octet-stream" },
        body: selectedFile,
      });
      if (!putRes.ok) return notify("Transfer failed", "Upload did not complete.", "error");
      const finalRes = await fetch("/api/files/finalize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ intentId }),
      });
      const finalBody = await finalRes.json();
      if (!finalRes.ok) return notify("Finalization failed", finalBody.error, "error");
      notify("File uploaded", `${selectedFile.name} stored securely.`, "success");
      setSelectedFile(null);
      setUploadOpen(false);
      void load();
    } finally {
      setUploading(false);
    }
  }

  const usedPct =
    quota && quota.storage_quota_bytes > 0
      ? Math.min(100, Math.round((quota.storage_used_bytes / quota.storage_quota_bytes) * 100))
      : 0;

  return (
    <div>
      <PageHeader
        eyebrow="Private Storage"
        title="Files & Folders"
        description="Folders, lightbox previews, immutable version history, expiring share links, and policy-gated downloads."
        actions={
          <>
            <Button size="sm" variant="secondary" onClick={() => setFolderOpen(true)}>
              <FolderPlus className="h-3.5 w-3.5" />
              New folder
            </Button>
            <Button size="sm" onClick={() => setUploadOpen(true)}>
              <Upload className="h-3.5 w-3.5" />
              Upload file
            </Button>
          </>
        }
      />
      {error && <ErrorBanner message={error} onRetry={() => void load()} />}

      <div className="mb-5 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-4 py-3 text-xs text-[var(--text-muted)]">
        <div className="flex items-start gap-2.5">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[var(--warning)]" />
          <span>
            <strong className="text-[var(--text-main)]">Security policy:</strong> Files awaiting malware scanning are gated by organisation download policy.
          </span>
        </div>
        {quota && (
          <div className="flex items-center gap-3 tabular-nums">
            <div className="h-1.5 w-28 overflow-hidden rounded-full bg-[var(--bg-subtle)]">
              <div
                style={{ width: `${usedPct}%`, background: usedPct > 85 ? "var(--danger)" : "var(--primary)" }}
                className="h-full rounded-full"
              />
            </div>
            <span className="font-mono text-[11px] text-[var(--text-main)]">
              {formatBytes(quota.storage_used_bytes)} / {formatBytes(quota.storage_quota_bytes)}
            </span>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[220px_1fr]">
        <Card className="p-3 h-fit">
          <p className="mb-2 px-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-subtle)]">
            Folders
          </p>
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => setActiveFolderId("all")}
              className={`w-full rounded-lg px-2.5 py-1.5 text-left text-xs font-medium ${
                activeFolderId === "all"
                  ? "bg-[var(--primary-soft)] text-[var(--primary-ink)]"
                  : "text-[var(--text-main)] hover:bg-[var(--bg-subtle)]"
              }`}
            >
              All files
            </button>
            {folders.map((folder) => (
              <button
                key={folder.id}
                type="button"
                onClick={() => setActiveFolderId(folder.id)}
                className={`w-full truncate rounded-lg px-2.5 py-1.5 text-left text-xs font-medium ${
                  activeFolderId === folder.id
                    ? "bg-[var(--primary-soft)] text-[var(--primary-ink)]"
                    : "text-[var(--text-main)] hover:bg-[var(--bg-subtle)]"
                }`}
              >
                {folder.name}
              </button>
            ))}
          </div>
        </Card>

        <Card className="overflow-x-auto">
          {loading ? (
            <div className="space-y-3 p-6">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-10 animate-pulse rounded-lg bg-[var(--bg-subtle)]" />
              ))}
            </div>
          ) : files.length === 0 ? (
            <EmptyState
              icon={<HardDrive className="h-5 w-5" />}
              title="No files in this view"
              description="Upload documents, media, or PDFs directly to encrypted tenant storage."
              action={
                <Button onClick={() => setUploadOpen(true)}>
                  <Upload className="h-3.5 w-3.5" />
                  Upload file
                </Button>
              }
            />
          ) : (
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--border-default)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Version</th>
                  <th className="px-4 py-3">Size</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {files.map((f) => (
                  <tr key={f.id} className="border-b border-[var(--border-default)] last:border-0">
                    <td className="px-4 py-3 font-medium text-[var(--text-main)]">{f.name}</td>
                    <td className="px-4 py-3 font-mono text-xs text-[var(--text-subtle)]">v{f.current_version}</td>
                    <td className="px-4 py-3 font-mono text-xs text-[var(--text-muted)]">{formatBytes(f.size_bytes)}</td>
                    <td className="px-4 py-3">
                      <Badge tone={f.scan_status === "clean" ? "success" : f.scan_status === "quarantined" || f.scan_status === "blocked" ? "danger" : "warning"}>
                        {f.scan_status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          title="Preview"
                          aria-label={`Preview ${f.name}`}
                          onClick={() => void requestDownload(f.id, true, f)}
                          className="rounded p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-main)]"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Version history"
                          aria-label={`Version history for ${f.name}`}
                          onClick={() => void openVersions(f)}
                          className="rounded p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-main)]"
                        >
                          <History className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Create share link"
                          aria-label={`Share ${f.name}`}
                          onClick={() => {
                            setShareTarget(f);
                            setGeneratedShareUrl("");
                          }}
                          className="rounded p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-main)]"
                        >
                          <Link2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Download"
                          aria-label={`Download ${f.name}`}
                          onClick={() => void requestDownload(f.id)}
                          className="rounded p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-main)]"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Delete"
                          aria-label={`Delete ${f.name}`}
                          onClick={() => void deleteFile(f.id)}
                          className="rounded p-1.5 text-[var(--text-subtle)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      </div>

      <Modal open={folderOpen} onClose={() => setFolderOpen(false)} title="Create folder" maxWidth="max-w-sm">
        <form onSubmit={createFolder} className="space-y-4">
          <Input required value={newFolderName} onChange={(e) => setNewFolderName(e.target.value)} placeholder="Folder name" />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setFolderOpen(false)}>Cancel</Button>
            <Button type="submit">Create</Button>
          </div>
        </form>
      </Modal>

      <Modal open={uploadOpen} onClose={() => !uploading && setUploadOpen(false)} title="Upload to private storage">
        <div className="space-y-4">
          <Select value={uploadFolderId} onChange={(e) => setUploadFolderId(e.target.value)}>
            <option value="">Root (no folder)</option>
            {folders.map((f) => (
              <option key={f.id} value={f.id}>{f.name}</option>
            ))}
          </Select>
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const dropped = e.dataTransfer.files?.[0];
              if (dropped) setSelectedFile(dropped);
            }}
            onClick={() => inputRef.current?.click()}
            className="cursor-pointer rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-subtle)]/40 p-8 text-center hover:border-[var(--accent-bar)]"
          >
            <input ref={inputRef} type="file" className="hidden" onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)} />
            <Upload className="mx-auto h-6 w-6 text-[var(--primary-ink)]" />
            <p className="mt-3 text-sm font-medium">{selectedFile ? selectedFile.name : "Drop a file here, or click to browse"}</p>
            {selectedFile && <p className="mt-1 text-xs text-[var(--text-subtle)]">{formatBytes(selectedFile.size)}</p>}
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" disabled={uploading} onClick={() => setUploadOpen(false)}>Cancel</Button>
            <Button disabled={!selectedFile || uploading} onClick={() => void handleUpload()}>
              {uploading ? "Uploading..." : "Upload"}
            </Button>
          </div>
        </div>
      </Modal>

      <Modal open={Boolean(preview)} onClose={() => setPreview(null)} title={preview?.name ?? "Preview"} maxWidth="max-w-3xl">
        {preview && (
          preview.mime.startsWith("image/") ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={preview.url}
              alt={preview.name}
              loading="lazy"
              decoding="async"
              className="max-h-[65vh] w-full rounded-lg object-contain"
            />
          ) : preview.mime === "application/pdf" ? (
            <iframe title={preview.name} src={preview.url} className="h-[65vh] w-full rounded-lg border border-[var(--border-default)]" />
          ) : (
            <div className="py-8 text-center text-sm text-[var(--text-muted)]">
              <p>Inline preview is unavailable for this file type.</p>
              <a href={preview.url} target="_blank" rel="noopener noreferrer" className="mt-3 inline-block font-semibold text-[var(--primary-ink)] underline">
                Open signed link →
              </a>
            </div>
          )
        )}
      </Modal>

      <SlideOverDrawer
        open={Boolean(versionsDrawer)}
        onClose={() => setVersionsDrawer(null)}
        title="Version History"
        subtitle={versionsDrawer?.fileName}
      >
        <ul className="space-y-3 text-xs">
          {(versionsDrawer?.versions ?? []).map((v) => (
            <li key={v.id} className="rounded-xl border border-[var(--border-default)] p-3">
              <div className="flex items-center justify-between">
                <Badge tone="primary">v{v.version_number}</Badge>
                <span className="font-mono text-[var(--text-subtle)]">{formatBytes(v.size_bytes)}</span>
              </div>
              <p className="mt-1.5 text-[var(--text-muted)]">
                Uploaded by {v.uploaded_by_name ?? "Member"} · {new Date(v.created_at).toLocaleString()}
              </p>
            </li>
          ))}
        </ul>
      </SlideOverDrawer>

      <Modal open={Boolean(shareTarget)} onClose={() => setShareTarget(null)} title="Expiring Share Link">
        <form onSubmit={createShareLink} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="sh-hrs" className="block text-xs font-medium">Expires in (hours)</label>
              <Input id="sh-hrs" type="number" min={1} max={720} value={shareHours} onChange={(e) => setShareHours(e.target.value)} className="mt-1" />
            </div>
            <div>
              <label htmlFor="sh-max" className="block text-xs font-medium">Max downloads</label>
              <Input id="sh-max" type="number" min={1} max={1000} value={shareMaxDownloads} onChange={(e) => setShareMaxDownloads(e.target.value)} className="mt-1" />
            </div>
          </div>
          {generatedShareUrl && (
            <div className="flex items-center gap-2 rounded-lg border border-[var(--border-default)] bg-[var(--bg-subtle)] p-2.5 text-xs">
              <span className="truncate font-mono flex-1">{generatedShareUrl}</span>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  void navigator.clipboard.writeText(generatedShareUrl);
                  notify("Link copied", undefined, "success");
                }}
              >
                Copy
              </Button>
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setShareTarget(null)}>Close</Button>
            <Button type="submit">Generate link</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

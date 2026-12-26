"use client";

import { useEffect, useState } from "react";
import { Download, HardDrive, ShieldAlert } from "lucide-react";
import { Badge, Button, Card, EmptyState, ErrorBanner, PageHeader } from "@/components/ui/primitives";
import { formatBytes } from "@/lib/utils";
import { useToast } from "@/components/providers";

interface FileRow {
  id: string;
  name: string;
  mime_type: string;
  size_bytes: number;
  current_version: number;
  scan_status: string;
  updated_at: string;
}

export default function FilesPage() {
  const { notify } = useToast();
  const [files, setFiles] = useState<FileRow[]>([]);
  const [quota, setQuota] = useState<{ storage_quota_bytes: number; storage_used_bytes: number } | null>(null);
  const [error, setError] = useState("");

  async function load() {
    setError("");
    const res = await fetch("/api/files");
    const body = await res.json();
    if (!res.ok) setError(body.error ?? "Unable to load files");
    else {
      setFiles(body.data?.files ?? []);
      setQuota(body.data?.quota ?? null);
    }
  }

  useEffect(() => {
    let active = true;
    fetch("/api/files")
      .then(async (res) => {
        const body = await res.json();
        if (!active) return;
        if (!res.ok) setError(body.error ?? "Unable to load files");
        else {
          setFiles(body.data?.files ?? []);
          setQuota(body.data?.quota ?? null);
        }
      })
      .catch(() => { if (active) setError("Unable to load files"); });
    return () => { active = false; };
  }, []);

  async function requestDownload(id: string) {
    const res = await fetch(`/api/files/${id}/download`);
    const body = await res.json();
    if (!res.ok) return notify("Download blocked", body.error, "error");
    window.open(body.data.downloadUrl, "_blank", "noopener,noreferrer");
  }

  return (
    <div>
      <PageHeader
        eyebrow="Private Storage"
        title="Files & Folders"
        description="Tenant-bound private storage with upload intents, immutable versions, quotas, and short-lived download links."
      />
      {error && <ErrorBanner message={error} onRetry={load} />}

      <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-4 py-3 text-xs text-[var(--text-muted)]">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[var(--warning)]" />
        <span>
          <strong>Malware scanning disclosure:</strong> Files are marked <code>unscanned</code> unless a self-hosted scanner (such as ClamAV) is configured via <code>CLAMAV_SCAN_URL</code>.
          {quota && ` · Storage used: ${formatBytes(quota.storage_used_bytes)} / ${formatBytes(quota.storage_quota_bytes)}`}
        </span>
      </div>

      <Card className="overflow-x-auto">
        {files.length === 0 ? (
          <EmptyState
            icon={<HardDrive className="h-6 w-6" />}
            title="No files uploaded yet"
            description="Authorised uploads use server-issued upload intents directly to private object storage so large files bypass serverless function limits."
          />
        ) : (
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--border-default)] text-xs uppercase text-[var(--text-subtle)]">
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Version</th>
                <th className="px-4 py-3">Size</th>
                <th className="px-4 py-3">Scan status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {files.map((f) => (
                <tr key={f.id} className="border-b border-[var(--border-default)] last:border-0">
                  <td className="px-4 py-3 font-medium">{f.name}</td>
                  <td className="px-4 py-3 text-xs text-[var(--text-subtle)]">v{f.current_version}</td>
                  <td className="px-4 py-3 text-xs text-[var(--text-muted)]">{formatBytes(f.size_bytes)}</td>
                  <td className="px-4 py-3">
                    <Badge tone={f.scan_status === "clean" ? "success" : f.scan_status === "quarantined" || f.scan_status === "blocked" ? "danger" : "warning"}>
                      {f.scan_status}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Button size="sm" variant="secondary" onClick={() => requestDownload(f.id)}>
                      <Download className="h-3.5 w-3.5" />
                      Download
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}

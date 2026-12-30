"use client";

import {
  FormEvent,
  MouseEvent as ReactMouseEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Archive,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  ClipboardPaste,
  Copy,
  Download,
  Edit3,
  Eye,
  File,
  FileAudio,
  FileCode,
  FileImage,
  FileSpreadsheet,
  FileText,
  FileVideo,
  Folder,
  FolderInput,
  FolderOpen,
  FolderPlus,
  HardDrive,
  History,
  Info,
  LayoutGrid,
  Link2,
  List,
  Lock,
  MoreHorizontal,
  RotateCcw,
  Scissors,
  Search,
  Star,
  Trash2,
  Unlock,
  Upload,
} from "lucide-react";
import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  Input,
  Modal,
  Select,
  SlideOverDrawer,
} from "@/components/ui/primitives";
import { useToast } from "@/components/providers";
import { cn, formatBytes } from "@/lib/utils";

export interface ExplorerFile {
  id: string;
  project_id: string | null;
  folder_id: string | null;
  original_folder_id?: string | null;
  name: string;
  mime_type: string;
  size_bytes: number;
  checksum_sha256?: string | null;
  current_version: number;
  scan_status: string;
  locked_by?: string | null;
  locked_at?: string | null;
  visibility: string;
  is_starred?: boolean;
  uploader_name?: string | null;
  deleted_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ExplorerFolder {
  id: string;
  project_id: string | null;
  parent_folder_id: string | null;
  original_parent_folder_id?: string | null;
  name: string;
  visibility: string;
  is_starred?: boolean;
  deleted_at?: string | null;
  created_at: string;
}

interface VersionRow {
  id: string;
  version_number: number;
  size_bytes: number;
  mime_type: string;
  created_at: string;
}

interface ShareRow {
  id: string;
  expires_at: string;
  download_count: number;
  max_downloads: number | null;
  revoked_at: string | null;
}

interface Props {
  projectId?: string;
  projectName?: string;
  compact?: boolean;
}

type ViewMode = "list" | "grid";
type SortKey = "name" | "updated" | "size" | "type";
type TypeFilter = "all" | "image" | "pdf" | "doc" | "sheet" | "video" | "archive";
type SpecialView = "browse" | "starred" | "trash";

function fileIcon(mime: string, name: string) {
  const lower = name.toLowerCase();
  if (mime.startsWith("image/")) return FileImage;
  if (mime.startsWith("video/")) return FileVideo;
  if (mime.startsWith("audio/")) return FileAudio;
  if (mime.includes("spreadsheet") || lower.endsWith(".csv") || lower.endsWith(".xlsx")) return FileSpreadsheet;
  if (mime.includes("zip") || lower.endsWith(".tar") || lower.endsWith(".gz") || lower.endsWith(".rar")) return Archive;
  if (lower.endsWith(".ts") || lower.endsWith(".tsx") || lower.endsWith(".js") || lower.endsWith(".json") || lower.endsWith(".sql")) return FileCode;
  if (mime === "application/pdf" || mime.includes("word") || mime.startsWith("text/")) return FileText;
  return File;
}

function matchesTypeFilter(file: ExplorerFile, filter: TypeFilter): boolean {
  if (filter === "all") return true;
  const m = file.mime_type.toLowerCase();
  const n = file.name.toLowerCase();
  if (filter === "image") return m.startsWith("image/");
  if (filter === "pdf") return m === "application/pdf" || n.endsWith(".pdf");
  if (filter === "doc") return m.includes("word") || m.startsWith("text/") || n.endsWith(".md") || n.endsWith(".docx");
  if (filter === "sheet") return m.includes("spreadsheet") || n.endsWith(".csv") || n.endsWith(".xlsx");
  if (filter === "video") return m.startsWith("video/");
  if (filter === "archive") return m.includes("zip") || n.endsWith(".tar") || n.endsWith(".gz") || n.endsWith(".7z");
  return true;
}

export function ProjectFileExplorer({ projectId, projectName, compact = false }: Props) {
  const { notify } = useToast();
  const rootRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  const [files, setFiles] = useState<ExplorerFile[]>([]);
  const [folders, setFolders] = useState<ExplorerFolder[]>([]);
  const [quota, setQuota] = useState<{ storage_quota_bytes: number; storage_used_bytes: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);

  // Navigation history (Windows Explorer Back / Forward / Up)
  const [specialView, setSpecialView] = useState<SpecialView>("browse");
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [history, setHistory] = useState<Array<string | null>>([null]);
  const [historyIdx, setHistoryIdx] = useState(0);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());

  // View controls
  const [viewMode, setViewMode] = useState<ViewMode>("list");
  const [sortKey, setSortKey] = useState<SortKey>("name");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Selection & clipboard
  const [selectedFileIds, setSelectedFileIds] = useState<Set<string>>(() => new Set());
  const [selectedFolderIds, setSelectedFolderIds] = useState<Set<string>>(() => new Set());
  const [clipboard, setClipboard] = useState<{
    mode: "cut" | "copy";
    fileIds: string[];
    folderIds: string[];
  } | null>(null);

  // Inline rename
  const [renaming, setRenaming] = useState<{ kind: "file" | "folder"; id: string; value: string } | null>(null);

  // Drag-and-drop highlight
  const [dropTargetId, setDropTargetId] = useState<string | "root" | null>(null);
  const [draggingDesktop, setDraggingDesktop] = useState(false);

  // Context menu
  const [ctxMenu, setCtxMenu] = useState<{
    x: number;
    y: number;
    kind: "file" | "folder";
    id: string;
  } | null>(null);

  // Drawers & modals
  const [propertiesItem, setPropertiesItem] = useState<{ kind: "file" | "folder"; id: string } | null>(null);
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [creatingFolder, setCreatingFolder] = useState(false);

  const [moveOpen, setMoveOpen] = useState(false);
  const [moveTargetId, setMoveTargetId] = useState<string>("");

  const [preview, setPreview] = useState<{ name: string; mime: string; url: string } | null>(null);
  const [versionsFile, setVersionsFile] = useState<ExplorerFile | null>(null);
  const [versions, setVersions] = useState<VersionRow[]>([]);
  const [shareFile, setShareFile] = useState<ExplorerFile | null>(null);
  const [shares, setShares] = useState<ShareRow[]>([]);
  const [shareUrl, setShareUrl] = useState("");
  const [shareHours, setShareHours] = useState("72");
  const [emptyTrashOpen, setEmptyTrashOpen] = useState(false);

  const fetchData = useCallback(async (mode: SpecialView = specialView) => {
    setError("");
    const params = new URLSearchParams();
    if (projectId) params.set("projectId", projectId);
    if (mode === "trash") params.set("includeTrash", "true");
    if (mode === "starred") params.set("starred", "true");
    try {
      const res = await fetch(`/api/files?${params.toString()}`);
      const body = await res.json();
      if (!res.ok) {
        setError(body.error ?? "Unable to load files");
        return;
      }
      setFiles(body.data?.files ?? []);
      setFolders(body.data?.folders ?? []);
      setQuota(body.data?.quota ?? null);
    } catch {
      setError("Unable to load files");
    } finally {
      setLoading(false);
    }
  }, [projectId, specialView]);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams();
    if (projectId) params.set("projectId", projectId);
    if (specialView === "trash") params.set("includeTrash", "true");
    if (specialView === "starred") params.set("starred", "true");

    fetch(`/api/files?${params.toString()}`)
      .then(async (res) => {
        const body = await res.json();
        if (!active) return;
        if (!res.ok) {
          setError(body.error ?? "Unable to load files");
          return;
        }
        setFiles(body.data?.files ?? []);
        setFolders(body.data?.folders ?? []);
        setQuota(body.data?.quota ?? null);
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
  }, [projectId, specialView]);

  useEffect(() => {
    const close = () => setCtxMenu(null);
    window.addEventListener("click", close);
    return () => window.removeEventListener("click", close);
  }, []);

  const folderMap = useMemo(() => {
    const map = new Map<string, ExplorerFolder>();
    for (const f of folders) map.set(f.id, f);
    return map;
  }, [folders]);

  const breadcrumbs = useMemo(() => {
    const chain: ExplorerFolder[] = [];
    let cursor = currentFolderId;
    const guard = new Set<string>();
    while (cursor && !guard.has(cursor)) {
      guard.add(cursor);
      const fo = folderMap.get(cursor);
      if (!fo) break;
      chain.unshift(fo);
      cursor = fo.parent_folder_id;
    }
    return chain;
  }, [currentFolderId, folderMap]);

  function navigateTo(folderId: string | null) {
    setSpecialView("browse");
    setCurrentFolderId(folderId);
    setSelectedFileIds(new Set());
    setSelectedFolderIds(new Set());
    setHistory((prev) => {
      const next = prev.slice(0, historyIdx + 1);
      if (next[next.length - 1] !== folderId) next.push(folderId);
      setHistoryIdx(next.length - 1);
      return next;
    });
  }

  function goBack() {
    if (historyIdx <= 0) return;
    const nextIdx = historyIdx - 1;
    setHistoryIdx(nextIdx);
    setSpecialView("browse");
    setCurrentFolderId(history[nextIdx]);
  }

  function goForward() {
    if (historyIdx >= history.length - 1) return;
    const nextIdx = historyIdx + 1;
    setHistoryIdx(nextIdx);
    setSpecialView("browse");
    setCurrentFolderId(history[nextIdx]);
  }

  function goUp() {
    if (!currentFolderId) return;
    const parent = folderMap.get(currentFolderId)?.parent_folder_id ?? null;
    navigateTo(parent);
  }

  // Filtered & sorted items in current view
  const visibleFolders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return folders
      .filter((fo) => {
        if (specialView === "trash" || specialView === "starred") return !q || fo.name.toLowerCase().includes(q);
        if (q) return fo.name.toLowerCase().includes(q);
        return (fo.parent_folder_id ?? null) === currentFolderId;
      })
      .sort((a, b) => (sortDir === "asc" ? a.name.localeCompare(b.name) : b.name.localeCompare(a.name)));
  }, [folders, currentFolderId, searchQuery, specialView, sortDir]);

  const visibleFiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return files
      .filter((f) => {
        if (!matchesTypeFilter(f, typeFilter)) return false;
        if (specialView === "trash" || specialView === "starred") return !q || f.name.toLowerCase().includes(q);
        if (q) return f.name.toLowerCase().includes(q);
        return (f.folder_id ?? null) === currentFolderId;
      })
      .sort((a, b) => {
        const mult = sortDir === "asc" ? 1 : -1;
        if (sortKey === "size") return (Number(a.size_bytes) - Number(b.size_bytes)) * mult;
        if (sortKey === "updated") return (new Date(a.updated_at).getTime() - new Date(b.updated_at).getTime()) * mult;
        if (sortKey === "type") return a.mime_type.localeCompare(b.mime_type) * mult;
        return a.name.localeCompare(b.name) * mult;
      });
  }, [files, currentFolderId, searchQuery, specialView, sortKey, sortDir, typeFilter]);

  const totalSelected = selectedFileIds.size + selectedFolderIds.size;

  function selectItem(kind: "file" | "folder", id: string, e: ReactMouseEvent) {
    const multi = e.ctrlKey || e.metaKey || e.shiftKey;
    if (kind === "file") {
      setSelectedFileIds((prev) => {
        const next = multi ? new Set(prev) : new Set<string>();
        if (multi && next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      });
      if (!multi) setSelectedFolderIds(new Set());
    } else {
      setSelectedFolderIds((prev) => {
        const next = multi ? new Set(prev) : new Set<string>();
        if (multi && next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      });
      if (!multi) setSelectedFileIds(new Set());
    }
  }

  async function batchAction(
    action: "move" | "copy" | "delete" | "restore" | "permanent_delete" | "star" | "unstar",
    fileIds: string[],
    folderIds: string[],
    targetFolderId?: string | null
  ) {
    const res = await fetch("/api/files/batch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, fileIds, folderIds, targetFolderId }),
    });
    const body = await res.json();
    if (!res.ok) {
      notify("Operation failed", body.error ?? "Please try again.", "error");
      return false;
    }
    setSelectedFileIds(new Set());
    setSelectedFolderIds(new Set());
    await fetchData();
    return true;
  }

  async function deleteSelectionToTrash(fIds: string[], foIds: string[]) {
    if (fIds.length === 0 && foIds.length === 0) return;
    const ok = await batchAction("delete", fIds, foIds);
    if (ok) {
      notify(
        "Moved to Recycle Bin",
        `${fIds.length + foIds.length} item(s) moved to Trash.`,
        "info",
        {
          label: "Undo",
          onClick: () => {
            void batchAction("restore", fIds, foIds);
          },
        }
      );
    }
  }

  async function pasteClipboard() {
    if (!clipboard || specialView !== "browse") return;
    const action = clipboard.mode === "cut" ? "move" : "copy";
    const ok = await batchAction(action, clipboard.fileIds, clipboard.folderIds, currentFolderId);
    if (ok) {
      notify(action === "move" ? "Items moved" : "Items copied", "Clipboard applied to current folder.", "success");
      if (clipboard.mode === "cut") setClipboard(null);
    }
  }

  // Keyboard shortcuts scoped to explorer container
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (!rootRef.current || !rootRef.current.contains(document.activeElement)) return;
      const target = e.target as HTMLElement | null;
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "a") {
        e.preventDefault();
        setSelectedFileIds(new Set(visibleFiles.map((f) => f.id)));
        setSelectedFolderIds(new Set(visibleFolders.map((f) => f.id)));
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "c" && totalSelected > 0) {
        e.preventDefault();
        setClipboard({ mode: "copy", fileIds: Array.from(selectedFileIds), folderIds: Array.from(selectedFolderIds) });
        notify("Copied", `${totalSelected} item(s) copied to clipboard.`, "info");
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "x" && totalSelected > 0) {
        e.preventDefault();
        setClipboard({ mode: "cut", fileIds: Array.from(selectedFileIds), folderIds: Array.from(selectedFolderIds) });
        notify("Cut", `${totalSelected} item(s) ready to move.`, "info");
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "v" && clipboard) {
        e.preventDefault();
        void pasteClipboard();
      } else if (e.key === "F2" && totalSelected === 1) {
        e.preventDefault();
        if (selectedFileIds.size === 1) {
          const id = Array.from(selectedFileIds)[0];
          const f = files.find((item) => item.id === id);
          if (f) setRenaming({ kind: "file", id, value: f.name });
        } else {
          const id = Array.from(selectedFolderIds)[0];
          const fo = folders.find((item) => item.id === id);
          if (fo) setRenaming({ kind: "folder", id, value: fo.name });
        }
      } else if (e.key === "Delete" && totalSelected > 0 && specialView !== "trash") {
        e.preventDefault();
        void deleteSelectionToTrash(Array.from(selectedFileIds), Array.from(selectedFolderIds));
      } else if (e.key === "Backspace" && currentFolderId && specialView === "browse") {
        e.preventDefault();
        goUp();
      } else if (e.key === "Escape") {
        setSelectedFileIds(new Set());
        setSelectedFolderIds(new Set());
        setCtxMenu(null);
        setRenaming(null);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  async function createFolder(e: FormEvent) {
    e.preventDefault();
    if (!newFolderName.trim() || creatingFolder) return;
    setCreatingFolder(true);
    try {
      const res = await fetch("/api/files/folders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newFolderName.trim(),
          projectId: projectId ?? null,
          parentFolderId: specialView === "browse" ? currentFolderId : null,
          visibility: projectId ? "project" : "organisation",
        }),
      });
      const body = await res.json();
      if (!res.ok) return notify("Folder failed", body.error, "error");
      setNewFolderName("");
      setNewFolderOpen(false);
      notify("Folder created", body.data?.name ?? newFolderName, "success");
      await fetchData();
    } finally {
      setCreatingFolder(false);
    }
  }

  async function commitRename() {
    if (!renaming || !renaming.value.trim()) {
      setRenaming(null);
      return;
    }
    const url = renaming.kind === "file" ? `/api/files/${renaming.id}` : `/api/files/folders/${renaming.id}`;
    const res = await fetch(url, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: renaming.value.trim() }),
    });
    const body = await res.json();
    setRenaming(null);
    if (!res.ok) return notify("Rename failed", body.error, "error");
    notify("Renamed", body.data?.name ?? "Updated", "success");
    await fetchData();
  }

  async function uploadSingleFile(file: globalThis.File, targetFolderId: string | null) {
    const intentRes = await fetch("/api/files/upload-intent", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fileName: file.name,
        mimeType: file.type || "application/octet-stream",
        sizeBytes: file.size,
        projectId: projectId ?? null,
        folderId: targetFolderId,
        visibility: projectId ? "project" : "organisation",
      }),
    });
    const intentBody = await intentRes.json();
    if (!intentRes.ok) throw new Error(intentBody.error ?? `Upload rejected for ${file.name}`);

    const { uploadIntentId, signedUploadUrl } = intentBody.data;
    if (signedUploadUrl) {
      const putRes = await fetch(signedUploadUrl, {
        method: "PUT",
        headers: { "Content-Type": file.type || "application/octet-stream" },
        body: file,
      });
      if (!putRes.ok) throw new Error(`Storage upload failed for ${file.name}`);
    }

    const finRes = await fetch("/api/files/finalize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ uploadIntentId }),
    });
    if (!finRes.ok) {
      const finBody = await finRes.json();
      throw new Error(finBody.error ?? `Finalize failed for ${file.name}`);
    }
  }

  async function handleUploadList(list: FileList | null) {
    if (!list || list.length === 0) return;
    setUploading(true);
    let okCount = 0;
    try {
      const folderCache = new Map<string, string>();
      for (const file of Array.from(list)) {
        try {
          let targetFolder = specialView === "browse" ? currentFolderId : null;
          const rel = (file as globalThis.File & { webkitRelativePath?: string }).webkitRelativePath;
          if (rel && rel.includes("/")) {
            const parts = rel.split("/").slice(0, -1);
            let parent = targetFolder;
            let key = parent ?? "root";
            for (const part of parts) {
              key += `/${part}`;
              const cached = folderCache.get(key);
              if (cached) {
                parent = cached;
              } else {
                const fRes = await fetch("/api/files/folders", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    name: part,
                    projectId: projectId ?? null,
                    parentFolderId: parent,
                    visibility: projectId ? "project" : "organisation",
                  }),
                });
                if (fRes.ok) {
                  const fBody = await fRes.json();
                  parent = fBody.data.id;
                  folderCache.set(key, fBody.data.id);
                }
              }
            }
            targetFolder = parent;
          }
          await uploadSingleFile(file, targetFolder);
          okCount += 1;
        } catch (err) {
          notify("Upload error", err instanceof Error ? err.message : file.name, "error");
        }
      }
      if (okCount > 0) notify("Upload complete", `${okCount} file(s) uploaded.`, "success");
      await fetchData();
    } finally {
      setUploading(false);
    }
  }

  async function openDownloadOrPreview(file: ExplorerFile, mode: "preview" | "download") {
    const res = await fetch(`/api/files/${file.id}/download`);
    const body = await res.json();
    if (!res.ok) return notify("Access blocked", body.error ?? "File unavailable", "error");
    const url = body.data?.downloadUrl as string | undefined;
    if (!url) return notify("Unavailable", "No signed URL returned.", "error");
    if (mode === "preview") {
      setPreview({ name: file.name, mime: file.mime_type, url });
    } else {
      window.open(url, "_blank", "noopener,noreferrer");
    }
  }

  async function toggleStar(kind: "file" | "folder", id: string, current: boolean) {
    const url = kind === "file" ? `/api/files/${id}` : `/api/files/folders/${id}`;
    const res = await fetch(url, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isStarred: !current }),
    });
    if (res.ok) await fetchData();
  }

  async function toggleLock(file: ExplorerFile) {
    const res = await fetch(`/api/files/${file.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ locked: !file.locked_by }),
    });
    const body = await res.json();
    if (!res.ok) return notify("Lock failed", body.error, "error");
    notify(file.locked_by ? "File unlocked" : "File locked", file.name, "success");
    await fetchData();
  }

  async function openVersions(file: ExplorerFile) {
    setVersionsFile(file);
    const res = await fetch(`/api/files/${file.id}/versions`);
    if (res.ok) setVersions((await res.json()).data ?? []);
  }

  async function openShare(file: ExplorerFile) {
    setShareFile(file);
    setShareUrl("");
    const res = await fetch(`/api/files/${file.id}/share`);
    if (res.ok) setShares((await res.json()).data ?? []);
  }

  async function createShare() {
    if (!shareFile) return;
    const res = await fetch(`/api/files/${shareFile.id}/share`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ expiresInHours: Number(shareHours) || 72, allowDownload: true }),
    });
    const body = await res.json();
    if (!res.ok) return notify("Share failed", body.error, "error");
    setShareUrl(body.data?.shareUrl ?? "");
    const listRes = await fetch(`/api/files/${shareFile.id}/share`);
    if (listRes.ok) setShares((await listRes.json()).data ?? []);
  }

  async function handleMoveDrop(targetFolderId: string | null, e: React.DragEvent) {
    e.preventDefault();
    setDropTargetId(null);
    setDraggingDesktop(false);

    const payload = e.dataTransfer.getData("application/peerup-explorer");
    if (payload) {
      const parsed = JSON.parse(payload) as { fileIds: string[]; folderIds: string[] };
      const ok = await batchAction("move", parsed.fileIds, parsed.folderIds, targetFolderId);
      if (ok) notify("Moved", "Items moved to destination folder.", "success");
      return;
    }

    if (e.dataTransfer.files?.length) {
      setUploading(true);
      try {
        for (const f of Array.from(e.dataTransfer.files)) {
          await uploadSingleFile(f, targetFolderId);
        }
        notify("Uploaded", `${e.dataTransfer.files.length} file(s) uploaded.`, "success");
        await fetchData();
      } catch (err) {
        notify("Upload failed", err instanceof Error ? err.message : "Error", "error");
      } finally {
        setUploading(false);
      }
    }
  }

  function renderTree(parentId: string | null, depth = 0) {
    const children = folders.filter(
      (fo) => !fo.deleted_at && (fo.parent_folder_id ?? null) === parentId
    );
    return children.map((fo) => {
      const hasKids = folders.some((other) => !other.deleted_at && other.parent_folder_id === fo.id);
      const isExpanded = expandedIds.has(fo.id);
      const active = specialView === "browse" && currentFolderId === fo.id;
      return (
        <div key={fo.id}>
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDropTargetId(fo.id);
            }}
            onDragLeave={() => setDropTargetId(null)}
            onDrop={(e) => void handleMoveDrop(fo.id, e)}
            className={cn(
              "flex items-center gap-1 rounded-lg px-1.5 py-1.5 text-xs transition-colors",
              active
                ? "bg-[var(--primary-soft)] font-semibold text-[var(--primary-ink)]"
                : "text-[var(--text-main)] hover:bg-[var(--bg-subtle)]",
              dropTargetId === fo.id && "ring-2 ring-[var(--accent-bar)]"
            )}
            style={{ paddingLeft: `${8 + depth * 14}px` }}
          >
            <button
              type="button"
              onClick={() => {
                setExpandedIds((prev) => {
                  const next = new Set(prev);
                  if (next.has(fo.id)) next.delete(fo.id);
                  else next.add(fo.id);
                  return next;
                });
              }}
              className="grid h-4 w-4 place-items-center text-[var(--text-subtle)]"
              aria-label={isExpanded ? "Collapse folder" : "Expand folder"}
            >
              {hasKids ? (isExpanded ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />) : null}
            </button>
            <button
              type="button"
              onClick={() => navigateTo(fo.id)}
              className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
            >
              {active ? <FolderOpen className="h-3.5 w-3.5 shrink-0" /> : <Folder className="h-3.5 w-3.5 shrink-0" />}
              <span className="truncate">{fo.name}</span>
            </button>
          </div>
          {isExpanded && renderTree(fo.id, depth + 1)}
        </div>
      );
    });
  }

  const activePropFile = propertiesItem?.kind === "file" ? files.find((f) => f.id === propertiesItem.id) : null;
  const activePropFolder = propertiesItem?.kind === "folder" ? folders.find((f) => f.id === propertiesItem.id) : null;
  const quotaPct = quota && quota.storage_quota_bytes > 0
    ? Math.min(100, (Number(quota.storage_used_bytes) / Number(quota.storage_quota_bytes)) * 100)
    : 0;

  return (
    <div
      ref={rootRef}
      tabIndex={0}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) {
          e.preventDefault();
          setDraggingDesktop(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDraggingDesktop(false);
      }}
      onDrop={(e) => {
        if (e.dataTransfer.files?.length) void handleMoveDrop(currentFolderId, e);
      }}
      className={cn(
        "relative rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] outline-none",
        draggingDesktop && "ring-2 ring-[var(--accent-bar)]"
      )}
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => {
          void handleUploadList(e.target.files);
          e.currentTarget.value = "";
        }}
      />
      <input
        ref={folderInputRef}
        type="file"
        webkitdirectory=""
        multiple
        className="hidden"
        onChange={(e) => {
          void handleUploadList(e.target.files);
          e.currentTarget.value = "";
        }}
      />

      {/* Top Explorer Command Bar */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[var(--border-default)] px-3 py-2.5">
        <div className="flex items-center gap-1">
          <Button size="sm" variant="ghost" disabled={historyIdx <= 0} onClick={goBack} aria-label="Back">
            <ArrowLeft className="h-3.5 w-3.5" />
          </Button>
          <Button size="sm" variant="ghost" disabled={historyIdx >= history.length - 1} onClick={goForward} aria-label="Forward">
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
          <Button size="sm" variant="ghost" disabled={!currentFolderId || specialView !== "browse"} onClick={goUp} aria-label="Up one folder">
            <ArrowUp className="h-3.5 w-3.5" />
          </Button>
        </div>

        {/* Breadcrumb address bar */}
        <div className="flex min-w-[200px] flex-1 items-center gap-1 overflow-x-auto rounded-lg border border-[var(--border-default)] bg-[var(--bg-app)] px-2.5 py-1.5 text-xs">
          <button
            type="button"
            onClick={() => navigateTo(null)}
            onDragOver={(e) => {
              e.preventDefault();
              setDropTargetId("root");
            }}
            onDrop={(e) => void handleMoveDrop(null, e)}
            className={cn(
              "shrink-0 rounded px-1.5 py-0.5 font-medium hover:bg-[var(--bg-subtle)]",
              dropTargetId === "root" && "ring-1 ring-[var(--accent-bar)]"
            )}
          >
            {specialView === "trash"
              ? "Recycle Bin"
              : specialView === "starred"
              ? "Quick Access"
              : projectName || "Workspace Files"}
          </button>
          {specialView === "browse" &&
            breadcrumbs.map((bc) => (
              <div key={bc.id} className="flex shrink-0 items-center gap-1">
                <ChevronRight className="h-3 w-3 text-[var(--text-subtle)]" />
                <button
                  type="button"
                  onClick={() => navigateTo(bc.id)}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDropTargetId(bc.id);
                  }}
                  onDrop={(e) => void handleMoveDrop(bc.id, e)}
                  className={cn(
                    "rounded px-1.5 py-0.5 hover:bg-[var(--bg-subtle)]",
                    dropTargetId === bc.id && "ring-1 ring-[var(--accent-bar)]"
                  )}
                >
                  {bc.name}
                </button>
              </div>
            ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {specialView !== "trash" ? (
            <>
              <Button size="sm" variant="secondary" onClick={() => setNewFolderOpen(true)}>
                <FolderPlus className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Folder</span>
              </Button>
              <Button size="sm" variant="secondary" disabled={uploading} onClick={() => folderInputRef.current?.click()}>
                <FolderInput className="h-3.5 w-3.5" />
                <span className="hidden md:inline">Upload folder</span>
              </Button>
              <Button size="sm" disabled={uploading} onClick={() => fileInputRef.current?.click()}>
                <Upload className="h-3.5 w-3.5" />
                {uploading ? "Uploading..." : "Upload"}
              </Button>
              {clipboard && (
                <Button size="sm" variant="secondary" onClick={() => void pasteClipboard()}>
                  <ClipboardPaste className="h-3.5 w-3.5" />
                  Paste ({clipboard.fileIds.length + clipboard.folderIds.length})
                </Button>
              )}
            </>
          ) : (
            <Button
              size="sm"
              variant="secondary"
              disabled={files.length === 0 && folders.length === 0}
              onClick={() => setEmptyTrashOpen(true)}
              className="text-[var(--danger)]"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Empty Trash
            </Button>
          )}
        </div>
      </div>

      {/* Filter & View toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-default)] px-3 py-2 text-xs">
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-subtle)]" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search files and folders..."
            className="h-8 pl-8 text-xs"
          />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value as TypeFilter)} className="h-8 w-32 text-xs">
            <option value="all">All types</option>
            <option value="image">Images</option>
            <option value="pdf">PDFs</option>
            <option value="doc">Documents</option>
            <option value="sheet">Spreadsheets</option>
            <option value="video">Videos</option>
            <option value="archive">Archives</option>
          </Select>
          <Select
            value={`${sortKey}:${sortDir}`}
            onChange={(e) => {
              const [k, d] = e.target.value.split(":") as [SortKey, "asc" | "desc"];
              setSortKey(k);
              setSortDir(d);
            }}
            className="h-8 w-36 text-xs"
          >
            <option value="name:asc">Name (A-Z)</option>
            <option value="name:desc">Name (Z-A)</option>
            <option value="updated:desc">Newest first</option>
            <option value="updated:asc">Oldest first</option>
            <option value="size:desc">Largest first</option>
            <option value="type:asc">Type</option>
          </Select>
          <div className="flex rounded-lg border border-[var(--border-default)] p-0.5">
            <button
              type="button"
              onClick={() => setViewMode("list")}
              aria-label="List view"
              className={cn("rounded p-1", viewMode === "list" ? "bg-[var(--primary-soft)] text-[var(--primary-ink)]" : "text-[var(--text-muted)]")}
            >
              <List className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              aria-label="Grid view"
              className={cn("rounded p-1", viewMode === "grid" ? "bg-[var(--primary-soft)] text-[var(--primary-ink)]" : "text-[var(--text-muted)]")}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Main 2-column Explorer Body */}
      <div className={cn("grid grid-cols-1", compact ? "lg:grid-cols-[200px_1fr]" : "lg:grid-cols-[230px_1fr]")}>
        {/* Left Navigation Tree */}
        <aside className="space-y-3 border-b border-[var(--border-default)] p-2.5 lg:border-b-0 lg:border-r">
          <div className="space-y-0.5">
            <button
              type="button"
              onClick={() => {
                setSpecialView("starred");
                setSelectedFileIds(new Set());
                setSelectedFolderIds(new Set());
              }}
              className={cn(
                "flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-xs font-medium",
                specialView === "starred" ? "bg-[var(--primary-soft)] text-[var(--primary-ink)]" : "hover:bg-[var(--bg-subtle)]"
              )}
            >
              <Star className="h-3.5 w-3.5" />
              Quick Access
            </button>
            <button
              type="button"
              onClick={() => navigateTo(null)}
              className={cn(
                "flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-xs font-medium",
                specialView === "browse" && !currentFolderId ? "bg-[var(--primary-soft)] text-[var(--primary-ink)]" : "hover:bg-[var(--bg-subtle)]"
              )}
            >
              <HardDrive className="h-3.5 w-3.5" />
              All Files
            </button>
            <button
              type="button"
              onClick={() => {
                setSpecialView("trash");
                setSelectedFileIds(new Set());
                setSelectedFolderIds(new Set());
              }}
              className={cn(
                "flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-xs font-medium",
                specialView === "trash" ? "bg-[var(--danger-soft)] text-[var(--danger)]" : "hover:bg-[var(--bg-subtle)]"
              )}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Recycle Bin
            </button>
          </div>

          {specialView === "browse" && (
            <div>
              <p className="mb-1 px-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-subtle)]">
                Folders
              </p>
              <div className="max-h-72 space-y-0.5 overflow-y-auto">{renderTree(null)}</div>
            </div>
          )}

          {quota && (
            <div className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-app)] p-2.5 text-[11px]">
              <div className="flex justify-between text-[var(--text-muted)]">
                <span>Storage</span>
                <span className="font-mono tabular-nums">{quotaPct.toFixed(0)}%</span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                <div className="h-full rounded-full" style={{ width: `${quotaPct}%`, background: "var(--primary)" }} />
              </div>
              <p className="mt-1 font-mono text-[10px] text-[var(--text-subtle)] tabular-nums">
                {formatBytes(Number(quota.storage_used_bytes))} / {formatBytes(Number(quota.storage_quota_bytes))}
              </p>
            </div>
          )}
        </aside>

        {/* Right File Canvas */}
        <div className="min-h-[380px] p-3">
          {error && <ErrorBanner message={error} onRetry={() => void fetchData()} />}

          {/* Floating Batch Action Bar */}
          <AnimatePresence>
            {totalSelected > 0 && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-chrome)] bg-[var(--bg-elevated)] px-3 py-2 text-xs shadow-[var(--shadow-md)]"
              >
                <span className="font-semibold text-[var(--text-main)]">{totalSelected} selected</span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {specialView !== "trash" ? (
                    <>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          setClipboard({
                            mode: "cut",
                            fileIds: Array.from(selectedFileIds),
                            folderIds: Array.from(selectedFolderIds),
                          })
                        }
                      >
                        <Scissors className="h-3.5 w-3.5" />
                        Cut
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          setClipboard({
                            mode: "copy",
                            fileIds: Array.from(selectedFileIds),
                            folderIds: Array.from(selectedFolderIds),
                          })
                        }
                      >
                        <Copy className="h-3.5 w-3.5" />
                        Copy
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setMoveOpen(true)}>
                        <FolderInput className="h-3.5 w-3.5" />
                        Move
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => void batchAction("star", Array.from(selectedFileIds), Array.from(selectedFolderIds))}
                      >
                        <Star className="h-3.5 w-3.5" />
                        Star
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => void deleteSelectionToTrash(Array.from(selectedFileIds), Array.from(selectedFolderIds))}
                        className="text-[var(--danger)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => void batchAction("restore", Array.from(selectedFileIds), Array.from(selectedFolderIds))}
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Restore
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          void batchAction("permanent_delete", Array.from(selectedFileIds), Array.from(selectedFolderIds))
                        }
                        className="text-[var(--danger)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete forever
                      </Button>
                    </>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {loading ? (
            <div className="space-y-2">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-11 animate-pulse rounded-lg bg-[var(--bg-subtle)]" />
              ))}
            </div>
          ) : visibleFolders.length === 0 && visibleFiles.length === 0 ? (
            <EmptyState
              icon={specialView === "trash" ? <Trash2 className="h-5 w-5" /> : <FolderOpen className="h-5 w-5" />}
              title={specialView === "trash" ? "Recycle Bin is empty" : "This folder is empty"}
              description={
                specialView === "trash"
                  ? "Deleted files and folders appear here so you can restore them anytime."
                  : "Drop files here from your computer, create a subfolder, or click Upload."
              }
            />
          ) : viewMode === "grid" ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
              {visibleFolders.map((fo) => {
                const selected = selectedFolderIds.has(fo.id);
                const isCut = clipboard?.mode === "cut" && clipboard.folderIds.includes(fo.id);
                return (
                  <motion.div
                    key={fo.id}
                    layout
                    whileHover={{ y: -2 }}
                    draggable={specialView === "browse"}
                    onDragStart={(e) => {
                      const de = e as unknown as React.DragEvent;
                      de.dataTransfer?.setData(
                        "application/peerup-explorer",
                        JSON.stringify({ fileIds: [], folderIds: [fo.id] })
                      );
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDropTargetId(fo.id);
                    }}
                    onDrop={(e) => void handleMoveDrop(fo.id, e)}
                    onClick={(e) => selectItem("folder", fo.id, e)}
                    onDoubleClick={() => (specialView === "browse" ? navigateTo(fo.id) : undefined)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      setCtxMenu({ x: e.clientX, y: e.clientY, kind: "folder", id: fo.id });
                    }}
                    className={cn(
                      "cursor-pointer rounded-xl border p-3.5 text-center transition-colors",
                      selected ? "border-[var(--accent-bar)] bg-[var(--primary-soft)]/50" : "border-[var(--border-default)] hover:border-[var(--border-chrome)]",
                      dropTargetId === fo.id && "ring-2 ring-[var(--accent-bar)]",
                      isCut && "opacity-45"
                    )}
                  >
                    <Folder className="mx-auto h-9 w-9 text-[var(--primary-ink)]" />
                    <p className="mt-2 truncate text-xs font-medium">{fo.name}</p>
                    <p className="mt-0.5 text-[10px] text-[var(--text-subtle)]">Folder</p>
                  </motion.div>
                );
              })}

              {visibleFiles.map((f) => {
                const Icon = fileIcon(f.mime_type, f.name);
                const selected = selectedFileIds.has(f.id);
                const isCut = clipboard?.mode === "cut" && clipboard.fileIds.includes(f.id);
                return (
                  <motion.div
                    key={f.id}
                    layout
                    whileHover={{ y: -2 }}
                    draggable={specialView === "browse"}
                    onDragStart={(e) => {
                      const de = e as unknown as React.DragEvent;
                      de.dataTransfer?.setData(
                        "application/peerup-explorer",
                        JSON.stringify({ fileIds: [f.id], folderIds: [] })
                      );
                    }}
                    onClick={(e) => selectItem("file", f.id, e)}
                    onDoubleClick={() => void openDownloadOrPreview(f, "preview")}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      setCtxMenu({ x: e.clientX, y: e.clientY, kind: "file", id: f.id });
                    }}
                    className={cn(
                      "cursor-pointer rounded-xl border p-3.5 text-center transition-colors",
                      selected ? "border-[var(--accent-bar)] bg-[var(--primary-soft)]/50" : "border-[var(--border-default)] hover:border-[var(--border-chrome)]",
                      isCut && "opacity-45"
                    )}
                  >
                    <Icon className="mx-auto h-9 w-9 text-[var(--text-muted)]" />
                    <p className="mt-2 truncate text-xs font-medium">{f.name}</p>
                    <p className="mt-0.5 font-mono text-[10px] text-[var(--text-subtle)] tabular-nums">
                      {formatBytes(Number(f.size_bytes))}
                    </p>
                  </motion.div>
                );
              })}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-default)] text-[10px] font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
                    <th className="px-2.5 py-2">Name</th>
                    <th className="hidden px-2.5 py-2 sm:table-cell">Type</th>
                    <th className="hidden px-2.5 py-2 md:table-cell">Size</th>
                    <th className="hidden px-2.5 py-2 lg:table-cell">Modified</th>
                    <th className="px-2.5 py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  <AnimatePresence initial={false}>
                    {visibleFolders.map((fo) => {
                      const selected = selectedFolderIds.has(fo.id);
                      const isCut = clipboard?.mode === "cut" && clipboard.folderIds.includes(fo.id);
                      return (
                        <motion.tr
                          key={`fo-${fo.id}`}
                          layout
                          exit={{ opacity: 0, height: 0 }}
                          draggable={specialView === "browse"}
                          onDragStart={(e) => {
                            const de = e as unknown as React.DragEvent;
                            de.dataTransfer?.setData(
                              "application/peerup-explorer",
                              JSON.stringify({ fileIds: [], folderIds: [fo.id] })
                            );
                          }}
                          onDragOver={(e) => {
                            e.preventDefault();
                            setDropTargetId(fo.id);
                          }}
                          onDrop={(e) => void handleMoveDrop(fo.id, e)}
                          onClick={(e) => selectItem("folder", fo.id, e)}
                          onDoubleClick={() => (specialView === "browse" ? navigateTo(fo.id) : undefined)}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            setCtxMenu({ x: e.clientX, y: e.clientY, kind: "folder", id: fo.id });
                          }}
                          className={cn(
                            "cursor-pointer border-b border-[var(--border-default)] last:border-0 transition-colors",
                            selected ? "bg-[var(--primary-soft)]/50" : "hover:bg-[var(--bg-subtle)]/50",
                            dropTargetId === fo.id && "ring-1 ring-inset ring-[var(--accent-bar)]",
                            isCut && "opacity-45"
                          )}
                        >
                          <td className="px-2.5 py-2.5">
                            <div className="flex items-center gap-2">
                              <Folder className="h-4 w-4 shrink-0 text-[var(--primary-ink)]" />
                              {renaming?.kind === "folder" && renaming.id === fo.id ? (
                                <Input
                                  autoFocus
                                  value={renaming.value}
                                  onChange={(e) => setRenaming({ ...renaming, value: e.target.value })}
                                  onBlur={() => void commitRename()}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter") void commitRename();
                                    if (e.key === "Escape") setRenaming(null);
                                  }}
                                  className="h-7 text-xs"
                                />
                              ) : (
                                <span className="truncate font-medium">{fo.name}</span>
                              )}
                              {fo.is_starred && <Star className="h-3 w-3 shrink-0 fill-current text-[var(--warning)]" />}
                            </div>
                          </td>
                          <td className="hidden px-2.5 py-2.5 text-[var(--text-subtle)] sm:table-cell">Folder</td>
                          <td className="hidden px-2.5 py-2.5 text-[var(--text-subtle)] md:table-cell">—</td>
                          <td className="hidden px-2.5 py-2.5 font-mono text-[11px] text-[var(--text-subtle)] lg:table-cell">
                            {new Date(fo.created_at).toLocaleDateString()}
                          </td>
                          <td className="px-2.5 py-2.5 text-right">
                            <button
                              type="button"
                              aria-label={`Folder actions for ${fo.name}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                setCtxMenu({ x: e.clientX, y: e.clientY, kind: "folder", id: fo.id });
                              }}
                              className="rounded p-1 hover:bg-[var(--bg-subtle)]"
                            >
                              <MoreHorizontal className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </motion.tr>
                      );
                    })}

                    {visibleFiles.map((f) => {
                      const Icon = fileIcon(f.mime_type, f.name);
                      const selected = selectedFileIds.has(f.id);
                      const isCut = clipboard?.mode === "cut" && clipboard.fileIds.includes(f.id);
                      return (
                        <motion.tr
                          key={`fi-${f.id}`}
                          layout
                          exit={{ opacity: 0, height: 0 }}
                          draggable={specialView === "browse"}
                          onDragStart={(e) => {
                            const de = e as unknown as React.DragEvent;
                            de.dataTransfer?.setData(
                              "application/peerup-explorer",
                              JSON.stringify({ fileIds: [f.id], folderIds: [] })
                            );
                          }}
                          onClick={(e) => selectItem("file", f.id, e)}
                          onDoubleClick={() => void openDownloadOrPreview(f, "preview")}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            setCtxMenu({ x: e.clientX, y: e.clientY, kind: "file", id: f.id });
                          }}
                          className={cn(
                            "cursor-pointer border-b border-[var(--border-default)] last:border-0 transition-colors",
                            selected ? "bg-[var(--primary-soft)]/50" : "hover:bg-[var(--bg-subtle)]/50",
                            isCut && "opacity-45"
                          )}
                        >
                          <td className="px-2.5 py-2.5">
                            <div className="flex items-center gap-2">
                              <Icon className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                              {renaming?.kind === "file" && renaming.id === f.id ? (
                                <Input
                                  autoFocus
                                  value={renaming.value}
                                  onChange={(e) => setRenaming({ ...renaming, value: e.target.value })}
                                  onBlur={() => void commitRename()}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter") void commitRename();
                                    if (e.key === "Escape") setRenaming(null);
                                  }}
                                  className="h-7 text-xs"
                                />
                              ) : (
                                <span className="truncate font-medium">{f.name}</span>
                              )}
                              {f.is_starred && <Star className="h-3 w-3 shrink-0 fill-current text-[var(--warning)]" />}
                              {f.locked_by && <Lock className="h-3 w-3 shrink-0 text-[var(--warning)]" />}
                            </div>
                          </td>
                          <td className="hidden px-2.5 py-2.5 text-[var(--text-subtle)] sm:table-cell">
                            {f.mime_type.split("/")[1]?.slice(0, 12) ?? "file"}
                          </td>
                          <td className="hidden px-2.5 py-2.5 font-mono tabular-nums text-[var(--text-subtle)] md:table-cell">
                            {formatBytes(Number(f.size_bytes))}
                          </td>
                          <td className="hidden px-2.5 py-2.5 font-mono text-[11px] text-[var(--text-subtle)] lg:table-cell">
                            {new Date(f.updated_at).toLocaleDateString()}
                          </td>
                          <td className="px-2.5 py-2.5 text-right">
                            <div className="inline-flex items-center gap-0.5">
                              {specialView !== "trash" ? (
                                <>
                                  <button
                                    type="button"
                                    aria-label={`Preview ${f.name}`}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      void openDownloadOrPreview(f, "preview");
                                    }}
                                    className="rounded p-1 hover:bg-[var(--bg-subtle)]"
                                  >
                                    <Eye className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    aria-label={`Download ${f.name}`}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      void openDownloadOrPreview(f, "download");
                                    }}
                                    className="rounded p-1 hover:bg-[var(--bg-subtle)]"
                                  >
                                    <Download className="h-3.5 w-3.5" />
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  aria-label={`Restore ${f.name}`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    void batchAction("restore", [f.id], []);
                                  }}
                                  className="rounded p-1 text-[var(--success)] hover:bg-[var(--success-soft)]"
                                >
                                  <RotateCcw className="h-3.5 w-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                aria-label={`More actions for ${f.name}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setCtxMenu({ x: e.clientX, y: e.clientY, kind: "file", id: f.id });
                                }}
                                className="rounded p-1 hover:bg-[var(--bg-subtle)]"
                              >
                                <MoreHorizontal className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </motion.tr>
                      );
                    })}
                  </AnimatePresence>
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Right-click Context Menu */}
      {ctxMenu && (() => {
        const isFile = ctxMenu.kind === "file";
        const targetFile = isFile ? files.find((f) => f.id === ctxMenu.id) : null;
        const targetFolder = !isFile ? folders.find((f) => f.id === ctxMenu.id) : null;
        const name = targetFile?.name ?? targetFolder?.name ?? "";
        const starred = Boolean(targetFile?.is_starred ?? targetFolder?.is_starred);
        return (
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ top: Math.min(ctxMenu.y, window.innerHeight - 280), left: Math.min(ctxMenu.x, window.innerWidth - 210) }}
            className="fixed z-[75] w-52 rounded-xl border border-[var(--border-chrome)] bg-[var(--bg-elevated)]/95 p-1.5 text-xs shadow-[var(--shadow-lg)] backdrop-blur-md"
          >
            {specialView === "trash" ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    void batchAction("restore", isFile ? [ctxMenu.id] : [], isFile ? [] : [ctxMenu.id]);
                    setCtxMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-[var(--bg-subtle)]"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Restore
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void batchAction("permanent_delete", isFile ? [ctxMenu.id] : [], isFile ? [] : [ctxMenu.id]);
                    setCtxMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-[var(--danger)] hover:bg-[var(--danger-soft)]"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Delete permanently
                </button>
              </>
            ) : (
              <>
                {isFile && targetFile && (
                  <>
                    <button type="button" onClick={() => { void openDownloadOrPreview(targetFile, "preview"); setCtxMenu(null); }} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-[var(--bg-subtle)]">
                      <Eye className="h-3.5 w-3.5" /> Open preview
                    </button>
                    <button type="button" onClick={() => { void openDownloadOrPreview(targetFile, "download"); setCtxMenu(null); }} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-[var(--bg-subtle)]">
                      <Download className="h-3.5 w-3.5" /> Download
                    </button>
                  </>
                )}
                {!isFile && (
                  <button type="button" onClick={() => { navigateTo(ctxMenu.id); setCtxMenu(null); }} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-[var(--bg-subtle)]">
                    <FolderOpen className="h-3.5 w-3.5" /> Open folder
                  </button>
                )}
                <button type="button" onClick={() => { setRenaming({ kind: ctxMenu.kind, id: ctxMenu.id, value: name }); setCtxMenu(null); }} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-[var(--bg-subtle)]">
                  <Edit3 className="h-3.5 w-3.5" /> Rename <span className="ml-auto font-mono text-[10px] text-[var(--text-subtle)]">F2</span>
                </button>
                <button type="button" onClick={() => {
                  setClipboard({ mode: "cut", fileIds: isFile ? [ctxMenu.id] : [], folderIds: isFile ? [] : [ctxMenu.id] });
                  setCtxMenu(null);
                }} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-[var(--bg-subtle)]">
                  <Scissors className="h-3.5 w-3.5" /> Cut
                </button>
                <button type="button" onClick={() => {
                  setClipboard({ mode: "copy", fileIds: isFile ? [ctxMenu.id] : [], folderIds: isFile ? [] : [ctxMenu.id] });
                  setCtxMenu(null);
                }} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-[var(--bg-subtle)]">
                  <Copy className="h-3.5 w-3.5" /> Copy
                </button>
                <button type="button" onClick={() => { void toggleStar(ctxMenu.kind, ctxMenu.id, starred); setCtxMenu(null); }} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-[var(--bg-subtle)]">
                  <Star className="h-3.5 w-3.5" /> {starred ? "Remove favorite" : "Add to Quick Access"}
                </button>
                {isFile && targetFile && (
                  <>
                    <button type="button" onClick={() => { void toggleLock(targetFile); setCtxMenu(null); }} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-[var(--bg-subtle)]">
                      {targetFile.locked_by ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                      {targetFile.locked_by ? "Unlock file" : "Lock file"}
                    </button>
                    <button type="button" onClick={() => { void openVersions(targetFile); setCtxMenu(null); }} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-[var(--bg-subtle)]">
                      <History className="h-3.5 w-3.5" /> Version history
                    </button>
                    <button type="button" onClick={() => { void openShare(targetFile); setCtxMenu(null); }} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-[var(--bg-subtle)]">
                      <Link2 className="h-3.5 w-3.5" /> Share link
                    </button>
                  </>
                )}
                <button type="button" onClick={() => { setPropertiesItem({ kind: ctxMenu.kind, id: ctxMenu.id }); setCtxMenu(null); }} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-[var(--bg-subtle)]">
                  <Info className="h-3.5 w-3.5" /> Properties
                </button>
                <div className="my-1 border-t border-[var(--border-default)]" />
                <button
                  type="button"
                  onClick={() => {
                    void deleteSelectionToTrash(isFile ? [ctxMenu.id] : [], isFile ? [] : [ctxMenu.id]);
                    setCtxMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-[var(--danger)] hover:bg-[var(--danger-soft)]"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Move to Trash
                </button>
              </>
            )}
          </div>
        );
      })()}

      {/* New Folder Modal */}
      <Modal open={newFolderOpen} onClose={() => setNewFolderOpen(false)} title="Create folder">
        <form onSubmit={createFolder} className="space-y-4">
          <Input
            autoFocus
            required
            placeholder="Folder name"
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setNewFolderOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={creatingFolder}>{creatingFolder ? "Creating..." : "Create"}</Button>
          </div>
        </form>
      </Modal>

      {/* Move To Modal */}
      <Modal open={moveOpen} onClose={() => setMoveOpen(false)} title="Move selected items">
        <div className="space-y-4">
          <Select value={moveTargetId} onChange={(e) => setMoveTargetId(e.target.value)}>
            <option value="">Root folder</option>
            {folders
              .filter((fo) => !fo.deleted_at && !selectedFolderIds.has(fo.id))
              .map((fo) => (
                <option key={fo.id} value={fo.id}>{fo.name}</option>
              ))}
          </Select>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setMoveOpen(false)}>Cancel</Button>
            <Button
              onClick={async () => {
                await batchAction("move", Array.from(selectedFileIds), Array.from(selectedFolderIds), moveTargetId || null);
                setMoveOpen(false);
                notify("Moved", "Items moved successfully.", "success");
              }}
            >
              Move here
            </Button>
          </div>
        </div>
      </Modal>

      {/* Lightbox Preview Modal */}
      <Modal open={Boolean(preview)} onClose={() => setPreview(null)} title={preview?.name ?? "Preview"}>
        {preview && (
          preview.mime.startsWith("image/") ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview.url} alt={preview.name} loading="lazy" decoding="async" className="max-h-[65vh] w-full rounded-lg object-contain" />
          ) : preview.mime === "application/pdf" ? (
            <iframe title={preview.name} src={preview.url} className="h-[65vh] w-full rounded-lg border border-[var(--border-default)]" />
          ) : (
            <div className="space-y-3 text-sm">
              <p className="text-[var(--text-muted)]">Inline preview is not available for this file type.</p>
              <a href={preview.url} target="_blank" rel="noopener noreferrer">
                <Button>Download file</Button>
              </a>
            </div>
          )
        )}
      </Modal>

      {/* Properties Inspector Drawer */}
      <SlideOverDrawer
        open={Boolean(propertiesItem)}
        onClose={() => setPropertiesItem(null)}
        title="Properties"
        subtitle={activePropFile?.name ?? activePropFolder?.name ?? ""}
      >
        {activePropFile && (
          <dl className="space-y-3 text-xs">
            <div className="flex justify-between border-b border-[var(--border-default)] pb-2"><dt className="text-[var(--text-subtle)]">Type</dt><dd className="font-mono">{activePropFile.mime_type}</dd></div>
            <div className="flex justify-between border-b border-[var(--border-default)] pb-2"><dt className="text-[var(--text-subtle)]">Size</dt><dd className="font-mono tabular-nums">{formatBytes(Number(activePropFile.size_bytes))}</dd></div>
            <div className="flex justify-between border-b border-[var(--border-default)] pb-2"><dt className="text-[var(--text-subtle)]">Version</dt><dd className="font-mono">v{activePropFile.current_version}</dd></div>
            <div className="flex justify-between border-b border-[var(--border-default)] pb-2"><dt className="text-[var(--text-subtle)]">Uploaded by</dt><dd>{activePropFile.uploader_name ?? "Member"}</dd></div>
            <div className="flex justify-between border-b border-[var(--border-default)] pb-2"><dt className="text-[var(--text-subtle)]">Visibility</dt><dd><Badge tone="neutral">{activePropFile.visibility}</Badge></dd></div>
            <div className="flex justify-between border-b border-[var(--border-default)] pb-2"><dt className="text-[var(--text-subtle)]">Scan status</dt><dd><Badge tone={activePropFile.scan_status === "clean" ? "success" : "warning"}>{activePropFile.scan_status}</Badge></dd></div>
            <div className="flex justify-between border-b border-[var(--border-default)] pb-2"><dt className="text-[var(--text-subtle)]">Created</dt><dd className="font-mono">{new Date(activePropFile.created_at).toLocaleString()}</dd></div>
            <div className="flex justify-between border-b border-[var(--border-default)] pb-2"><dt className="text-[var(--text-subtle)]">Modified</dt><dd className="font-mono">{new Date(activePropFile.updated_at).toLocaleString()}</dd></div>
            {activePropFile.checksum_sha256 && (
              <div><dt className="text-[var(--text-subtle)]">SHA-256</dt><dd className="mt-1 break-all rounded bg-[var(--bg-subtle)] p-2 font-mono text-[10px]">{activePropFile.checksum_sha256}</dd></div>
            )}
          </dl>
        )}
        {activePropFolder && (
          <dl className="space-y-3 text-xs">
            <div className="flex justify-between border-b border-[var(--border-default)] pb-2"><dt className="text-[var(--text-subtle)]">Kind</dt><dd>Folder</dd></div>
            <div className="flex justify-between border-b border-[var(--border-default)] pb-2"><dt className="text-[var(--text-subtle)]">Visibility</dt><dd><Badge tone="neutral">{activePropFolder.visibility}</Badge></dd></div>
            <div className="flex justify-between border-b border-[var(--border-default)] pb-2"><dt className="text-[var(--text-subtle)]">Created</dt><dd className="font-mono">{new Date(activePropFolder.created_at).toLocaleString()}</dd></div>
          </dl>
        )}
      </SlideOverDrawer>

      {/* Version History Drawer */}
      <SlideOverDrawer
        open={Boolean(versionsFile)}
        onClose={() => setVersionsFile(null)}
        title="Version history"
        subtitle={versionsFile?.name ?? ""}
      >
        {versions.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">No previous versions recorded.</p>
        ) : (
          <ul className="divide-y divide-[var(--border-default)] text-xs">
            {versions.map((v) => (
              <li key={v.id} className="flex items-center justify-between py-2.5">
                <span className="font-mono font-semibold">v{v.version_number}</span>
                <span className="text-[var(--text-subtle)]">{formatBytes(Number(v.size_bytes))}</span>
                <span className="font-mono text-[11px] text-[var(--text-subtle)]">{new Date(v.created_at).toLocaleString()}</span>
              </li>
            ))}
          </ul>
        )}
      </SlideOverDrawer>

      {/* Share Link Modal */}
      <Modal open={Boolean(shareFile)} onClose={() => setShareFile(null)} title={`Share ${shareFile?.name ?? "file"}`}>
        <div className="space-y-4 text-xs">
          <div className="flex items-center gap-2">
            <Select value={shareHours} onChange={(e) => setShareHours(e.target.value)} className="w-40">
              <option value="24">Expires in 24h</option>
              <option value="72">Expires in 3 days</option>
              <option value="168">Expires in 7 days</option>
            </Select>
            <Button size="sm" onClick={() => void createShare()}>Generate link</Button>
          </div>
          {shareUrl && <Input readOnly value={shareUrl} onFocus={(e) => e.currentTarget.select()} />}
          {shares.length > 0 && (
            <ul className="divide-y divide-[var(--border-default)]">
              {shares.map((s) => (
                <li key={s.id} className="flex items-center justify-between py-2">
                  <span>Expires {new Date(s.expires_at).toLocaleDateString()}</span>
                  <Badge tone={s.revoked_at ? "danger" : "success"}>{s.revoked_at ? "Revoked" : "Active"}</Badge>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Modal>

      <ConfirmDialog
        open={emptyTrashOpen}
        title="Empty Recycle Bin?"
        description="This permanently deletes every file and folder currently in Trash. This action cannot be undone."
        confirmLabel="Empty Trash"
        danger
        onCancel={() => setEmptyTrashOpen(false)}
        onConfirm={async () => {
          await batchAction("permanent_delete", files.map((f) => f.id), folders.map((fo) => fo.id));
          setEmptyTrashOpen(false);
          notify("Trash emptied", "All deleted items were permanently removed.", "success");
        }}
      />
    </div>
  );
}

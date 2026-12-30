"use client";

import { PageHeader } from "@/components/ui/primitives";
import { ProjectFileExplorer } from "@/components/files/project-file-explorer";

export default function FilesPage() {
  return (
    <div>
      <PageHeader
        eyebrow="Storage"
        title="Files & Explorer"
        description="Browse organisation folders, manage versions, preview media, share expiring links, and restore items from Recycle Bin."
      />
      <ProjectFileExplorer />
    </div>
  );
}

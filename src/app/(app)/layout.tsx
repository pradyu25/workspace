import { Suspense, type ReactNode } from "react";
import { AppShell } from "@/components/layout/app-shell";

export default function WorkspaceGroupLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--bg-app)]" />}>
      <AppShell>{children}</AppShell>
    </Suspense>
  );
}

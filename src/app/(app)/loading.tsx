import { SkeletonGrid } from "@/components/ui/primitives";

export default function AppLoading() {
  return (
    <div className="space-y-6 py-2">
      <div className="h-12 w-64 animate-pulse rounded-lg bg-[var(--bg-subtle)]" />
      <SkeletonGrid count={4} />
      <div className="h-72 animate-pulse rounded-xl border border-[var(--border-default)] bg-[var(--bg-subtle)]" />
    </div>
  );
}

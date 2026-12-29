"use client";

import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button, Card } from "@/components/ui/primitives";

export default function AppError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <Card className="mx-auto my-12 max-w-lg p-8 text-center">
      <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-[var(--danger-soft)] text-[var(--danger)]">
        <AlertTriangle className="h-6 w-6" />
      </span>
      <h2 className="mt-4 text-lg font-semibold text-[var(--text-main)]">Something went wrong</h2>
      <p className="mt-1.5 text-sm text-[var(--text-muted)]">
        This view encountered an unexpected error. Try reloading the section.
      </p>
      <div className="mt-6 flex justify-center">
        <Button onClick={reset}>
          <RefreshCw className="h-4 w-4" />
          Try again
        </Button>
      </div>
    </Card>
  );
}

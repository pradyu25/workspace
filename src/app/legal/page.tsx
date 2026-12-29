import Link from "next/link";
import { LegalShell } from "@/components/layout/legal-shell";
import { Badge, Card } from "@/components/ui/primitives";
import { getLegalPolicies } from "@/lib/legal/policies";
import { publicEnv } from "@/lib/env";

export default function LegalIndexPage() {
  const policies = getLegalPolicies({
    legalName: publicEnv.operatorLegalName,
    contactEmail: publicEnv.operatorContactEmail,
    address: publicEnv.operatorAddress,
    jurisdiction: publicEnv.governingJurisdiction,
  });

  const ready = Boolean(
    publicEnv.operatorLegalName &&
      publicEnv.operatorContactEmail &&
      publicEnv.operatorAddress &&
      publicEnv.governingJurisdiction
  );

  return (
    <LegalShell>
      <div className="mb-8">
        <h1 className="text-3xl font-semibold tracking-tight text-[var(--text-main)]">
          Legal & Governance Policies
        </h1>
        <p className="mt-2 text-sm text-[var(--text-muted)]">
          Version-controlled policy templates for Peerup Collective.
        </p>
        {!ready && (
          <div role="status" className="mt-4 rounded-xl border border-amber-300/60 bg-[var(--warning-soft)] p-4 text-sm text-[var(--warning)]">
            <strong>Legal readiness gate:</strong> Operator identity, address, contact email, and governing jurisdiction have not yet been configured in environment variables. Review these templates with qualified counsel before public launch.
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {policies.map((policy) => (
          <Link key={policy.slug} href={`/legal/${policy.slug}`}>
            <Card className="h-full p-5 transition-colors hover:border-[var(--primary)]">
              <div className="flex items-start justify-between gap-2">
                <h2 className="text-base font-semibold text-[var(--text-main)]">{policy.title}</h2>
                <Badge tone="neutral">{policy.version}</Badge>
              </div>
              <p className="mt-2 text-sm text-[var(--text-muted)]">{policy.summary}</p>
            </Card>
          </Link>
        ))}
      </div>
    </LegalShell>
  );
}

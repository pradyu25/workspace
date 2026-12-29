import Link from "next/link";
import { notFound } from "next/navigation";
import { LegalShell } from "@/components/layout/legal-shell";
import { Badge, Card } from "@/components/ui/primitives";
import { getLegalPolicies } from "@/lib/legal/policies";
import { publicEnv } from "@/lib/env";

export function generateStaticParams() {
  return getLegalPolicies().map((p) => ({ slug: p.slug }));
}

export default async function LegalDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const policies = getLegalPolicies({
    legalName: publicEnv.operatorLegalName,
    contactEmail: publicEnv.operatorContactEmail,
    address: publicEnv.operatorAddress,
    jurisdiction: publicEnv.governingJurisdiction,
  });

  const policy = policies.find((p) => p.slug === slug);
  if (!policy) notFound();

  return (
    <LegalShell>
      <Link href="/legal" className="text-xs font-medium text-[var(--primary-ink)] hover:underline">
        ← Back to Legal Hub
      </Link>
      <Card className="mt-4 p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-default)] pb-4">
          <h1 className="text-2xl font-semibold text-[var(--text-main)]">{policy.title}</h1>
          <Badge tone="warning">Version {policy.version}</Badge>
        </div>
        <div className="mt-6 space-y-6">
          {policy.sections.map((section) => (
            <section key={section.heading}>
              <h2 className="text-base font-semibold text-[var(--text-main)]">{section.heading}</h2>
              <p className="mt-2 text-sm leading-7 text-[var(--text-muted)]">{section.body}</p>
            </section>
          ))}
        </div>
      </Card>
    </LegalShell>
  );
}

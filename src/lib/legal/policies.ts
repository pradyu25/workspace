export interface LegalPolicyTemplate {
  slug: string;
  title: string;
  version: string;
  summary: string;
  sections: Array<{ heading: string; body: string }>;
}

export function getLegalPolicies(operator?: {
  legalName?: string;
  contactEmail?: string;
  address?: string;
  jurisdiction?: string;
}): LegalPolicyTemplate[] {
  const name = operator?.legalName || "[OPERATOR CONFIGURATION REQUIRED: Legal Entity Name]";
  const email = operator?.contactEmail || "[OPERATOR CONFIGURATION REQUIRED: Privacy/Legal Contact Email]";
  const address = operator?.address || "[OPERATOR CONFIGURATION REQUIRED: Registered Business Address]";
  const jurisdiction = operator?.jurisdiction || "[OPERATOR CONFIGURATION REQUIRED: Governing Jurisdiction]";
  const version = "1.0.0-template";

  return [
    {
      slug: "privacy-policy",
      title: "Privacy Policy",
      version,
      summary: "Explains how workspace data, account information, and optional preferences are handled.",
      sections: [
        {
          heading: "1. Controller & Contact",
          body: `This template policy applies to Peerup Collective operated by ${name}, ${address}. Contact: ${email}. Legal review is required before public launch.`,
        },
        {
          heading: "2. Information Processed",
          body: "Only data necessary to deliver workspace functionality is processed: authentication identifiers, organisation memberships, projects, tasks, messages, files, collaborative documents, approvals, audit logs, and versioned consent records.",
        },
        {
          heading: "3. No Advertising Trackers",
          body: "Peerup Collective contains no third-party advertising trackers or hidden telemetry. First-party optional analytics is disabled by default and records only minimal, sanitised event metadata when explicitly opted in.",
        },
        {
          heading: "4. Your Rights & Requests",
          body: "Individuals may request access, export, correction, restriction, objection, or erasure of personal data through the Privacy Center or by contacting the operator listed above.",
        },
      ],
    },
    {
      slug: "terms-and-conditions",
      title: "Terms and Conditions",
      version,
      summary: "Template terms governing access to and use of Peerup Collective.",
      sections: [
        {
          heading: "1. Operator & Governing Law",
          body: `Operated by ${name}. Governing jurisdiction: ${jurisdiction}. Do not publish without counsel review and confirmed legal details.`,
        },
        {
          heading: "2. Customer Data Ownership",
          body: "Organisations retain ownership of projects, tasks, messages, documents, and files uploaded to their isolated tenant workspace.",
        },
        {
          heading: "3. Accounts & Security",
          body: "Users must keep credentials confidential, comply with organisation permissions, and report suspected unauthorised access promptly.",
        },
      ],
    },
    {
      slug: "cookie-policy",
      title: "Cookie Policy",
      version,
      summary: "Discloses strictly necessary authentication cookies and optional preference storage.",
      sections: [
        {
          heading: "1. Essential Cookies",
          body: "Authentication session cookies are required to maintain secure signed-in sessions and protect against CSRF attacks.",
        },
        {
          heading: "2. Optional Cookies & Analytics",
          body: "Optional analytics and non-essential preferences remain disabled by default unless explicitly enabled by the user. Consent may be withdrawn at any time from the Privacy Center.",
        },
      ],
    },
    {
      slug: "acceptable-use",
      title: "Acceptable Use Policy",
      version,
      summary: "Defines prohibited actions to keep tenants and users safe.",
      sections: [
        {
          heading: "1. Prohibited Content & Activity",
          body: "Users may not upload malware, attempt cross-tenant access, probe security controls without authorisation, send unlawful spam, or infringe intellectual property rights.",
        },
      ],
    },
    {
      slug: "data-retention",
      title: "Data Retention Policy",
      version,
      summary: "Configurable retention periods for audit logs, deleted files, invitations, and messages.",
      sections: [
        {
          heading: "1. Default Configurable Windows",
          body: "Defaults: 365 days audit log retention, 30 days deleted-file recovery window, 14 days inactive invitation retention. Organisation administrators can configure retention in the Administration Center.",
        },
      ],
    },
    {
      slug: "security-policy",
      title: "Security Policy",
      version,
      summary: "Technical controls including tenant isolation, RLS, private storage, and auditability.",
      sections: [
        {
          heading: "1. Architecture & Isolation",
          body: "Multi-tenant boundaries are enforced through PostgreSQL row-level security, server-side permission checks, private object storage paths, and immutable audit logs.",
        },
        {
          heading: "2. Malware Scanning Disclosure",
          body: "Files are marked unscanned unless a self-hosted scanner (such as ClamAV) is configured by the operator. Peerup Collective never claims a file was scanned when no scanner is connected.",
        },
      ],
    },
    {
      slug: "copyright-policy",
      title: "Copyright Policy",
      version,
      summary: "Open-source licensing notices and infringement reporting process.",
      sections: [
        {
          heading: "1. Reporting Infringement",
          body: `Submit copyright or content reports via the Privacy Center request form or by contacting ${email}.`,
        },
        {
          heading: "2. Provisional Brand Notice",
          body: "The name 'Peerup Collective' is provisional pending trademark and domain clearance by the operator.",
        },
      ],
    },
    {
      slug: "accessibility-statement",
      title: "Accessibility Statement",
      version,
      summary: "WCAG 2.2 Level AA target commitment and feedback channel.",
      sections: [
        {
          heading: "1. Target Standard",
          body: "Peerup Collective targets WCAG 2.2 Level AA compliance, including keyboard navigation, skip links, focus management, reduced-motion support, and tabular alternatives for timelines and charts.",
        },
        {
          heading: "2. Reporting Issues",
          body: `Accessibility barriers can be reported to ${email}. Full compliance requires ongoing assistive-technology auditing.`,
        },
      ],
    },
    {
      slug: "dpa-template",
      title: "Data Processing Agreement Template",
      version,
      summary: "Draft placeholder DPA template requiring legal execution before customer onboarding.",
      sections: [
        {
          heading: "1. Unexecuted Template Notice",
          body: `This document is a placeholder template only and creates no binding legal obligations until reviewed, completed, and executed by ${name} and the customer.`,
        },
      ],
    },
    {
      slug: "subprocessors",
      title: "Subprocessor Disclosures",
      version,
      summary: "Lists configured infrastructure providers used to host and operate the workspace.",
      sections: [
        {
          heading: "1. Configurable Providers",
          body: "Typical initial stack (if enabled by the operator): Vercel (hosting/compute) and Supabase (PostgreSQL, Auth, Realtime, private Storage). Self-hosted deployments may replace all listed providers.",
        },
      ],
    },
    {
      slug: "privacy-requests",
      title: "Privacy Request Information",
      version,
      summary: "How to submit data access, export, correction, or erasure requests.",
      sections: [
        {
          heading: "1. Request Channels",
          body: `Submit requests using the in-app Privacy Center or contact ${email}. Requests are logged with status tracking in the Administration Center.`,
        },
      ],
    },
  ];
}

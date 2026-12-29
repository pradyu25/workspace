/**
 * Peerup Collective — Playwright E2E Workflow Suite Specification
 *
 * Requires:
 *  - npm install -D @playwright/test && npx playwright install
 *  - Running app with live DATABASE_URL + Supabase Auth credentials
 *
 * Workflows covered:
 *  1. Auth sign-in / sign-up consent separation (optional analytics unticked by default)
 *  2. Organisation creation & member invitation acceptance
 *  3. Project CRUD, Kanban persistence across reload, timeline & deadline revisions
 *  4. Real-time messaging, private channel isolation, file upload/download policies
 *  5. Approval workflow (sequential/parallel + segregation of duties + rejection reason)
 *  6. Collaborative Tiptap + Yjs document editing & reconnect persistence
 *  7. Responsive viewports (360px, 390px, 768px, 1024px, 1280px, 1440px, 1920px)
 */
export const E2E_WORKFLOWS = [
  "auth-consent-separation",
  "org-creation-and-invite",
  "project-task-kanban-persistence",
  "timeline-deadline-revision",
  "private-channel-isolation",
  "file-upload-intent-and-quota",
  "approval-sod-and-rejection",
  "project-archive-restore",
  "automation-rule-creation",
  "report-csv-export",
  "privacy-consent-withdrawal",
  "collaborative-document-persistence",
  "mobile-navigation-drawer",
] as const;

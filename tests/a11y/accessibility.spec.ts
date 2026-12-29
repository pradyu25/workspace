/**
 * Peerup Collective — axe-core Accessibility Suite Specification
 *
 * Target standard: WCAG 2.2 Level AA.
 * Requires @playwright/test and @axe-core/playwright against a running server.
 */
export const A11Y_ROUTES = [
  "/",
  "/login",
  "/signup",
  "/legal",
  "/privacy-center",
  "/workspace",
  "/my-work",
  "/projects",
  "/calendar",
  "/messages",
  "/files",
  "/documents",
  "/approvals",
  "/workload",
  "/reports",
  "/automations",
  "/team",
  "/admin",
  "/settings",
] as const;

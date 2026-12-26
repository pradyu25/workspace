# Accessibility (WCAG 2.2 AA Target)

Implemented controls:
- Skip-to-main-content link (`.skip-link`) in root layout.
- Semantic HTML landmarks (`<header>`, `<nav>`, `<main>`, `<aside>`, `role="dialog"`, `role="tablist"`).
- Visible `:focus-visible` focus rings across interactive controls.
- Light, dark, and system themes using contrast-conscious custom properties.
- Reduced-motion support via both CSS `@media (prefers-reduced-motion: reduce)` and `<MotionConfig reducedMotion="user">`.
- Keyboard-accessible Kanban stage movement buttons (`←` / `→`) alongside `dnd-kit` keyboard sensor.
- Accessible tabular alternative on the interactive Gantt timeline (`Accessible table` toggle).
- Screen-reader-only summary table paired with Recharts schedule health visualizations.
- Discoverable keyboard shortcut guide (`?`) and command palette (`Ctrl/Cmd+K`).

**Verification status:** Automated `axe-core` browser audit (`tests/a11y/accessibility.spec.ts`) has not yet been executed in this environment because Playwright/Chromium are not installed. Do not claim full WCAG 2.2 AA conformance prior to manual screen-reader and axe-core auditing.

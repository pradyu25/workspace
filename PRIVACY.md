# Privacy & Governance

- No third-party advertising trackers or hidden telemetry.
- Optional analytics consent is **unticked and disabled by default** on `/signup` and `/privacy-center`.
- `POST /api/analytics/events` rejects events (`403`) unless the signed-in user has an active, non-withdrawn `optional_analytics` consent record.
- `sanitizeAnalyticsProperties()` strips sensitive keys (`password`, `token`, `secret`, `email`, `message`, `body`, `contentHtml`, etc.).
- 11 legal policy templates are published at `/legal` and `/legal/[slug]` with visible operator-configuration placeholders and a readiness gate banner.
- **No claim of automatic GDPR/DPDP/CCPA compliance** is made; legal counsel review is required prior to public launch.

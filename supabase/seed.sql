-- Peerup Collective — DEVELOPMENT & TEST SYNTHETIC SEED DATA ONLY
-- WARNING: NEVER run this file against a production database.
-- Run manually only in an isolated local/test PostgreSQL instance after migrations.

insert into policy_versions (slug, version, title, summary, requires_reacceptance)
values
  ('privacy-policy', '1.0.0-template', 'Privacy Policy', 'Template privacy notice requiring operator configuration before launch.', false),
  ('terms-and-conditions', '1.0.0-template', 'Terms and Conditions', 'Template terms of service requiring operator legal review.', false),
  ('cookie-policy', '1.0.0-template', 'Cookie Policy', 'Discloses essential session storage and optional disabled-by-default preference cookies.', false),
  ('acceptable-use', '1.0.0-template', 'Acceptable Use Policy', 'Rules governing safe and lawful workspace use.', false),
  ('data-retention', '1.0.0-template', 'Data Retention Policy', 'Configurable retention and recovery timeframes.', false),
  ('security-policy', '1.0.0-template', 'Security Policy', 'Overview of tenant isolation, encryption, and disclosure process.', false),
  ('copyright-policy', '1.0.0-template', 'Copyright Policy', 'IP ownership and infringement reporting workflow.', false),
  ('accessibility-statement', '1.0.0-template', 'Accessibility Statement', 'WCAG 2.2 AA target status and feedback instructions.', false),
  ('dpa-template', '1.0.0-template', 'Data Processing Agreement Template', 'Unexecuted template requiring counsel review.', false),
  ('subprocessors', '1.0.0-template', 'Subprocessor Disclosures', 'Configurable list of hosting, database, and optional providers.', false),
  ('privacy-requests', '1.0.0-template', 'Privacy Request Information', 'How individuals submit access, export, correction, or erasure requests.', false)
on conflict (slug, version) do nothing;

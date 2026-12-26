"use client";

import { FormEvent, useState } from "react";
import { LegalShell } from "@/components/layout/legal-shell";
import { Button, Card, Input, Select, Textarea } from "@/components/ui/primitives";
import { publicEnv } from "@/lib/env";

export default function PrivacyCenterPage() {
  const [analyticsEnabled, setAnalyticsEnabled] = useState(false);
  const [consentMsg, setConsentMsg] = useState("");
  const [reqEmail, setReqEmail] = useState("");
  const [reqType, setReqType] = useState("access");
  const [reqDetails, setReqDetails] = useState("");
  const [reqMsg, setReqMsg] = useState("");

  async function updateConsent(granted: boolean) {
    setAnalyticsEnabled(granted);
    setConsentMsg("");
    const res = await fetch("/api/privacy/consents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        purpose: "optional_analytics",
        policySlug: "privacy-policy",
        policyVersion: publicEnv.privacyPolicyVersion,
        granted,
      }),
    });
    const body = await res.json();
    setConsentMsg(
      res.ok
        ? granted
          ? "Optional analytics consent recorded."
          : "Optional analytics consent withdrawn."
        : body.error ?? "Sign in and configure PostgreSQL to persist consent records."
    );
  }

  async function submitPrivacyRequest(event: FormEvent) {
    event.preventDefault();
    setReqMsg("");
    const res = await fetch("/api/privacy/requests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        requesterEmail: reqEmail,
        requestType: reqType,
        details: reqDetails,
      }),
    });
    const body = await res.json();
    setReqMsg(
      res.ok
        ? `Request submitted (ID: ${body.data.id}). Status: ${body.data.status}.`
        : body.error ?? "Unable to submit privacy request."
    );
    if (res.ok) {
      setReqDetails("");
    }
  }

  return (
    <LegalShell>
      <h1 className="text-3xl font-semibold tracking-tight text-[var(--text-main)]">Privacy Center</h1>
      <p className="mt-2 text-sm text-[var(--text-muted)]">
        Manage optional consent preferences and submit data access, export, correction, erasure, or copyright requests.
      </p>

      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="p-6">
          <h2 className="text-base font-semibold text-[var(--text-main)]">Optional Analytics Preference</h2>
          <p className="mt-1.5 text-sm text-[var(--text-muted)]">
            Optional analytics is disabled by default. Withdrawing consent immediately stops recording optional events.
          </p>
          <div className="mt-5 flex items-center gap-3">
            <Button variant={analyticsEnabled ? "secondary" : "primary"} onClick={() => updateConsent(false)}>
              Disable / Withdraw
            </Button>
            <Button variant={analyticsEnabled ? "primary" : "secondary"} onClick={() => updateConsent(true)}>
              Opt in
            </Button>
          </div>
          {consentMsg && <p role="status" className="mt-3 text-xs text-[var(--text-muted)]">{consentMsg}</p>}
        </Card>

        <Card className="p-6">
          <h2 className="text-base font-semibold text-[var(--text-main)]">Submit Privacy or Copyright Request</h2>
          <form onSubmit={submitPrivacyRequest} className="mt-4 space-y-3">
            <div>
              <label htmlFor="req-email" className="block text-xs font-medium text-[var(--text-main)]">Contact email</label>
              <Input id="req-email" type="email" required value={reqEmail} onChange={(e) => setReqEmail(e.target.value)} className="mt-1" />
            </div>
            <div>
              <label htmlFor="req-type" className="block text-xs font-medium text-[var(--text-main)]">Request type</label>
              <Select id="req-type" value={reqType} onChange={(e) => setReqType(e.target.value)} className="mt-1">
                <option value="access">Data Access</option>
                <option value="export">Data Export</option>
                <option value="rectification">Correction / Rectification</option>
                <option value="erasure">Erasure / Deletion</option>
                <option value="restriction">Restriction</option>
                <option value="objection">Objection</option>
                <option value="copyright_report">Copyright / Content Report</option>
              </Select>
            </div>
            <div>
              <label htmlFor="req-details" className="block text-xs font-medium text-[var(--text-main)]">Details</label>
              <Textarea id="req-details" required minLength={10} rows={3} value={reqDetails} onChange={(e) => setReqDetails(e.target.value)} className="mt-1" />
            </div>
            <Button type="submit">Submit request</Button>
            {reqMsg && <p role="status" className="text-xs text-[var(--text-muted)]">{reqMsg}</p>}
          </form>
        </Card>
      </div>
    </LegalShell>
  );
}

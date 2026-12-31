/**
 * Transactional email helper (Resend HTTP API).
 * Gracefully no-ops when RESEND_API_KEY is not configured so local/preview
 * environments never fail while production can send branded HTML invites.
 */

interface SendInviteEmailParams {
  to: string;
  organisationName: string;
  roleLabel: string;
  inviteUrl: string;
  expiresAt: string;
  inviterName?: string | null;
}

export interface SendEmailResult {
  sent: boolean;
  reason?: string;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export async function sendInvitationEmail(params: SendInviteEmailParams): Promise<SendEmailResult> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    return { sent: false, reason: "Email provider (RESEND_API_KEY) is not configured" };
  }

  const from = process.env.EMAIL_FROM || "Peerup Collective <onboarding@peerup.in>";
  const orgSafe = escapeHtml(params.organisationName);
  const roleSafe = escapeHtml(params.roleLabel);
  const urlSafe = escapeHtml(params.inviteUrl);
  const inviterSafe = params.inviterName ? escapeHtml(params.inviterName) : "Your team";
  const expiryDate = new Date(params.expiresAt).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });

  const html = `
<!doctype html>
<html>
  <body style="margin:0;padding:32px 16px;background:#070709;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#f4f5f7;">
    <div style="max-width:520px;margin:0 auto;background:#111216;border:1px solid #22252d;border-radius:16px;padding:32px;">
      <div style="font-size:12px;letter-spacing:0.12em;text-transform:uppercase;color:#ff4d73;font-weight:700;">Workspace Invitation</div>
      <h1 style="margin:12px 0 8px;font-size:24px;line-height:1.25;color:#f4f5f7;">Join ${orgSafe}</h1>
      <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#a1a7b3;">
        ${inviterSafe} invited you to collaborate in <strong style="color:#f4f5f7;">${orgSafe}</strong> as <strong style="color:#f4f5f7;">${roleSafe}</strong>.
        Click the button below to accept and set your password.
      </p>
      <a href="${urlSafe}" style="display:inline-block;padding:12px 24px;background:#e11d48;color:#ffffff;text-decoration:none;border-radius:10px;font-size:14px;font-weight:600;">
        Accept invitation &amp; create password
      </a>
      <p style="margin:24px 0 0;font-size:12px;color:#7f8796;">
        This secure link expires on ${expiryDate}. If you didn&apos;t expect this email, you can safely ignore it.
      </p>
    </div>
  </body>
</html>`;

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [params.to],
        subject: `You're invited to join ${params.organisationName} on Peerup Collective`,
        html,
      }),
      signal: AbortSignal.timeout(8000),
    });

    if (!res.ok) {
      return { sent: false, reason: `Email provider returned ${res.status}` };
    }
    return { sent: true };
  } catch {
    return { sent: false, reason: "Email dispatch timed out" };
  }
}

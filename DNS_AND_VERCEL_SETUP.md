# Peerup Collective — Vercel, Free-Tier Supabase & `peerup.in` DNS Setup

## Current Live State (Verified 2026-12-29)

- **`pradyu25/peerup`** (`main`, Vite + React 19 + Three.js): **Already deployed on Vercel**
  - Vercel deployment: `https://vercel.com/musunuri-pradyumna-ravi-chandras-projects/peerup/6EygpRa96he7KjGrxZRTei5vJX3G` (commit `9b412c1`, status: `success`)
  - Live domains: `https://peerup.in` (`307` → `https://www.peerup.in/`, HTTP `200`) and `https://peerup-tau.vercel.app` (HTTP `200`)
  - Active nameservers: **`ns1.vercel-dns.com`**, **`ns2.vercel-dns.com`** (**Vercel DNS**)
- **`pradyu25/workspace`** (`master`, Next.js 16.5.3 portal — this repo): **Not yet deployed on Vercel.** Deploy this to a subdomain such as **`app.peerup.in`** or **`workspace.peerup.in`** so you do **not** overwrite the live `pradyu25/peerup` website on `peerup.in` / `www.peerup.in`.
- **GoDaddy Professional Email DNS records from `dns.pdf`:** **Currently MISSING** on `peerup.in` (`MX`, `TXT`, `_dmarc`, `email`, `secureserver0._domainkey`, `secureserver1._domainkey`, and `_autodiscover._tcp` all return empty).

---

## 1. Where to Add the DNS Records

Because `peerup.in` uses **`ns1.vercel-dns.com` / `ns2.vercel-dns.com`**, add the email DNS records in **Vercel** — **not** GoDaddy:

1. Open Vercel → Team **`musunuri-pradyumna-ravi-chandras-projects`** → **Domains** → **`peerup.in`** → **DNS Records**.
2. **Leave the existing Vercel `A` / `ALIAS` records for `peerup.in` (`@`) and `www.peerup.in` (`www`) untouched.**
3. Add all 9 GoDaddy Professional Email records below (exact values from `dns.pdf`):

### TXT Records

| Type | Name | Value |
| --- | --- | --- |
| `TXT` | `@` (or blank) | `T6949847` |
| `TXT` | `@` (or blank) | `v=spf1 include:secureserver.net -all` |
| `TXT` | `_dmarc` | `v=DMARC1; p=reject; rua=mailto:dmarc_rua@onsecureserver.net; adkim=r; aspf=r;` |

### CNAME Records

| Type | Name | Value |
| --- | --- | --- |
| `CNAME` | `email` | `email.secureserver.net` |
| `CNAME` | `secureserver0._domainkey` | `s1.dkim.peerup_in.010.onsecureserver.net.` |
| `CNAME` | `secureserver1._domainkey` | `s2.dkim.peerup_in.010.onsecureserver.net.` |

### MX Records

| Type | Name | Priority | Value |
| --- | --- | --- | --- |
| `MX` | `@` (or blank) | `0` | `smtp.secureserver.net` |
| `MX` | `@` (or blank) | `10` | `mailstore1.secureserver.net` |

### SRV Record

| Type | Name | Priority | Weight | Port | Target |
| --- | --- | --- | --- | --- | --- |
| `SRV` | `_autodiscover._tcp` | `100` | `1` | `443` | `autodiscover.secureserver.net` |

After adding all 9 records, wait for DNS propagation (usually minutes on Vercel DNS, up to 24 hours globally) and click **Check My Settings** in GoDaddy Email & Office.

---

## 2. Optional: `vercel dns add` CLI Commands (if using `VERCEL_TOKEN`)

```bash
# TXT records
vercel dns add peerup.in @ TXT "T6949847"
vercel dns add peerup.in @ TXT "v=spf1 include:secureserver.net -all"
vercel dns add peerup.in _dmarc TXT "v=DMARC1; p=reject; rua=mailto:dmarc_rua@onsecureserver.net; adkim=r; aspf=r;"

# CNAME records
vercel dns add peerup.in email CNAME email.secureserver.net
vercel dns add peerup.in secureserver0._domainkey CNAME s1.dkim.peerup_in.010.onsecureserver.net.
vercel dns add peerup.in secureserver1._domainkey CNAME s2.dkim.peerup_in.010.onsecureserver.net.

# MX records
vercel dns add peerup.in @ MX smtp.secureserver.net 0
vercel dns add peerup.in @ MX mailstore1.secureserver.net 10

# SRV record
vercel dns add peerup.in _autodiscover._tcp SRV 100 1 443 autodiscover.secureserver.net
```

---

## 3. Deploying `pradyu25/workspace` Portal (Recommended on `app.peerup.in`)

1. Create a free-tier project on [Supabase](https://supabase.com/dashboard) (**Mumbai / `ap-south-1`** to match `vercel.json` `bom1`).
2. Copy `DATABASE_URL` (Session/Transaction pooler URI, set `DATABASE_SSL=true`), `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`.
3. Create a **private** Storage bucket named `peerup-private-files`.
4. In **Authentication → URL Configuration**:
   - **Site URL:** `https://app.peerup.in`
   - **Redirect URLs:** `https://app.peerup.in/workspace`, `https://app.peerup.in/login`, `https://app.peerup.in/invite/*`
5. Run migrations against your Supabase PostgreSQL URL:
   ```bash
   DATABASE_URL="postgresql://..." DATABASE_SSL=true npm run db:migrate
   DATABASE_URL="postgresql://..." DATABASE_SSL=true npm run db:security-check
   ```
6. Import `pradyu25/workspace` in [Vercel](https://vercel.com/new) under `musunuri-pradyumna-ravi-chandras-projects`, configure environment variables from `.env.example` (setting `NEXT_PUBLIC_APP_URL=https://app.peerup.in` and `PEERUP_SIGNING_SECRET`), deploy, and attach domain **`app.peerup.in`** in **Project Settings → Domains**.
7. Verify `https://app.peerup.in/api/health` returns `200`.

> **Plan reminder:** Check current Vercel Hobby vs Pro terms if operating commercially, and remember Supabase Free Tier projects may pause after inactivity and do not include automated point-in-time recovery. Use `npm run backup:export` regularly.

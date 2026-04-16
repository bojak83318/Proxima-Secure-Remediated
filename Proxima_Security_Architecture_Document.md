# Proxima Security Architecture Document
**Classification:** Internal Engineering — Security Critical  
**Version:** 1.0-secure (Post Phase 1 & Phase 2 Hardening)  
**Date:** April 16, 2026  
**Author Role:** Senior Principal Security Engineer & Product Architect  
**Reference Audit:** OWASP LLM Top 10 Security Audit Report (Proxima v3)  
**Status:** COMPLETE — All Phase 1 & Phase 2 controls verified and operational

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [System Overview](#2-system-overview)
3. [Threat Model](#3-threat-model)
4. [Security Architecture](#4-security-architecture)
   - 4.1 [IPC Hardening — Unix Domain Socket + HMAC](#41-ipc-hardening)
   - 4.2 [REST API Authentication & CORS](#42-rest-api-authentication--cors)
   - 4.3 [Tool Permission Tier Framework](#43-tool-permission-tier-framework)
   - 4.4 [HITL Consent Modal & Path Blocklist](#44-hitl-consent-modal--path-blocklist)
   - 4.5 [Input/Output Sanitization Pipeline](#45-inputoutput-sanitization-pipeline)
   - 4.6 [Rate Limiting](#46-rate-limiting)
   - 4.7 [Dependency Lifecycle Management](#47-dependency-lifecycle-management)
   - 4.8 [Session TTL & Cleanup](#48-session-ttl--cleanup)
   - 4.9 [Security Audit Logging](#49-security-audit-logging)
   - 4.10 [Electron Security Flags](#410-electron-security-flags)
5. [OWASP LLM Top 10 Coverage Matrix](#5-owasp-llm-top-10-coverage-matrix)
6. [Acceptance Criteria & Test Results](#6-acceptance-criteria--test-results)
7. [Wazuh SIEM Integration](#7-wazuh-siem-integration)
8. [Operational Runbook](#8-operational-runbook)
9. [Security Anti-Patterns Eliminated](#9-security-anti-patterns-eliminated)
10. [Future Roadmap](#10-future-roadmap)

---

## 1. Executive Summary

Proxima is an Electron-based bridge connecting local MCP (Model Context Protocol) servers to web-based AI interfaces (ChatGPT, Claude). Following a formal OWASP LLM Top 10 security audit identifying **two CRITICAL**, **two HIGH**, and **one MEDIUM** severity vulnerabilities, a two-phase Zero-Trust hardening initiative was executed and completed.

**Pre-hardening risk surface:**
- Session hijacking of active ChatGPT/Claude sessions by any local process
- Remote Code Execution (RCE) via unsanitized LLM output passed to downstream toolchains
- Sensitive file exfiltration (e.g., `~/.ssh/id_rsa`) triggered by adversarial prompts without user knowledge
- Cross-site request forgery via unauthenticated REST API with wildcard CORS
- Supply chain compromise via known CVEs in `electron`, `@hono/node-server`, `lodash`

**Post-hardening state:**
- All CRITICAL and HIGH severity vulnerabilities remediated
- Zero `npm audit` vulnerabilities (verified in container)
- Full OWASP LLM Top 10 coverage achieved
- Proxima operating in **Zero-Trust Secure Gateway** mode
- Monitored by **Wazuh SIEM** agent on `proxima-dev` (v4.9.2, Ubuntu 24.04.4 LTS)

---

## 2. System Overview

### 2.1 What Is Proxima

Proxima is an Electron desktop application that:
- Hosts a local REST API (`:3210`) consumed by a browser extension
- Maintains a local IPC server for inter-process communication with MCP tool servers
- Proxies AI queries to Claude/ChatGPT using the user's authenticated browser session
- Exposes 45+ MCP tools to the AI (file access, web search, script execution, etc.)

### 2.2 Architecture Diagram (Post-Hardening)

```
┌─────────────────────────────────────────────────────────────────────────┐
│  Proxima Electron App (Trusted Host Process)                            │
│                                                                         │
│  ┌──────────────────────────────────────────────────────────────────┐   │
│  │  SECRET BOOTSTRAP (on app startup)                               │   │
│  │  crypto.randomBytes(32) → PROXIMA_SESSION_TOKEN (in-memory only) │   │
│  │  Token injected to extension via contextBridge IPC only          │   │
│  └──────────────────────────────────────────────────────────────────┘   │
│          │                                    │                         │
│          ▼                                    ▼                         │
│  REST API :3210                     Unix Domain Socket                  │
│  Auth: Bearer token                 /tmp/proxima.sock                   │
│  CORS: chrome-extension://* only    Auth: HMAC-SHA256 handshake         │
│  Rate-limited (20/60 req/min)       ALLOWED_IPC_ACTIONS allowlist       │
│          │                                    │                         │
│          ▼                                    ▼                         │
│  ┌────────────────────────────────────────────────────────────────┐     │
│  │  TOOL PERMISSION BROKER (ToolPermissionBroker.js)              │     │
│  │  Tier 1 (Silent): format_text, count_tokens, parse_json        │     │
│  │  Tier 2 (Notify): read_project_file, search_web                │     │
│  │  Tier 3 (Consent Required): analyze_file, run_shell_command    │     │
│  └────────────────────────────────────────────────────────────────┘     │
│          │                                                               │
│          ▼                                                               │
│  ┌────────────────────────────────────────────────────────────────┐     │
│  │  HITL CONSENT MODAL (dialog.showMessageBox)                    │     │
│  │  Permanent blocklist: ~/.ssh, .env, .gnupg, id_rsa             │     │
│  │  Session approval cache (in-memory, cleared on quit)           │     │
│  └────────────────────────────────────────────────────────────────┘     │
│          │                                                               │
│          ▼                                                               │
│  ┌────────────────────────────────────────────────────────────────┐     │
│  │  I/O SANITIZATION PIPELINE                                     │     │
│  │  Input: Unicode strip, injection pattern detection             │     │
│  │  Output: DOMPurify + 5-stage pipeline + response envelope      │     │
│  │  Prompt: Structured role separation + randomized delimiters    │     │
│  └────────────────────────────────────────────────────────────────┘     │
│          │                                                               │
│          ▼                                                               │
│  ┌────────────────────────────────────────────────────────────────┐     │
│  │  SECURITY AUDIT LOGGER (security-logger.cjs)                   │     │
│  │  JSON Lines → /root/.config/proxima/security-logs/audit.log    │     │
│  │  Events: AUTH_FAILURE, CONSENT_OUTCOME, RATE_LIMIT_HIT,        │     │
│  │          SESSION_WIPE_REQUESTED, INJECTION_DETECTED             │     │
│  └────────────────────────────────────────────────────────────────┘     │
│                                                                          │
└──────────────────────────────────────────────────────────────────────────┘
         │
         ▼
  Wazuh Agent (proxima-dev, v4.9.2)
  → Wazuh Manager (node01)
  → SIEM Alerts & FIM Monitoring
```

### 2.3 Key Files Modified

| File | Changes |
|---|---|
| `electron/main-v2.cjs` | Unix socket IPC, HMAC handshake, HITL modal, DOMPurify pipeline, Electron security flags |
| `electron/rest-api.cjs` | Bearer token auth middleware, CORS restriction, rate limiter, response envelope |
| `electron/security-logger.cjs` | NEW — JSON Lines rotating security audit log |
| `electron/consent-dialog.cjs` | NEW — HITL consent modal and path blocklist |
| `src/mcp-server-v3.js` | Structured prompt envelope, randomized delimiters, removed "Claude Hack" |
| `src/tool-permission-broker.js` | NEW — ToolPermissionBroker with Tier 1/2/3 enforcement |
| `src/tool-permissions.json` | NEW — 45+ tool tier classifications |
| `package.json` | Dependency updates: electron, @hono/node-server, lodash replacements |
| `.github/workflows/security-audit.yml` | NEW — CI security gate (npm audit --audit-level=high) |

---

## 3. Threat Model

### 3.1 Pre-Hardening Threat Actors & Risk

| Threat Actor | Attack Vector | Impact | Pre-Hardening Risk | Post-Hardening Status |
|---|---|---|---|---|
| Malicious webpage (CSRF) | `fetch()` to `localhost:3210` | LLM query abuse, session theft | **CRITICAL** | ✅ MITIGATED — Bearer token + CORS restriction |
| Malicious local process | Raw JSON to TCP port 19222 | Script injection, cookie theft | **CRITICAL** | ✅ MITIGATED — Unix socket + HMAC handshake |
| Adversarial LLM prompt | Injected via `analyze_file` | Sensitive file exfiltration | **HIGH** | ✅ MITIGATED — HITL modal + path blocklist |
| Indirect prompt injection | AI response with shell commands | RCE in downstream tool | **HIGH** | ✅ MITIGATED — Output sanitization pipeline |
| Compromised npm dependency | Supply chain exploit | Full system compromise | **HIGH** | ✅ MITIGATED — 0 vulnerabilities, CI gate |
| User-submitted prompt | Bypass system prompt via injection | Policy violation, data leak | **MEDIUM** | ✅ MITIGATED — Structured prompt envelope |

### 3.2 Residual Risk

| Risk | Notes |
|---|---|
| Physical access to machine | Out of scope — OS-level concern |
| Compromise of Electron process itself | Mitigated by sandbox: true, contextIsolation: true |
| Zero-day in DOMPurify | Low likelihood; mitigated by defense-in-depth (multiple layers) |
| Social engineering user to approve Tier 3 tools | User education; HITL modal shows resolved path and prompt preview |

---

## 4. Security Architecture

### 4.1 IPC Hardening

**Status:** ✅ COMPLETE (P1-001)  
**OWASP Coverage:** A01:2021 Broken Access Control, LLM10: Sensitive Info Disclosure  
**Severity Addressed:** CRITICAL

#### Implementation

The unauthenticated TCP server on port `19222` has been fully replaced with a **Unix Domain Socket** at `/tmp/proxima.sock`.

**Why this is more secure:**
- Unix domain sockets are filesystem objects — inaccessible to remote network connections by definition
- Governed by OS-level file permissions (mode `0600`, owned by current user)
- Cannot be accessed by remote attackers or browser-based SSRF

**HMAC-SHA256 Challenge-Response Handshake:**

```
Client connects to /tmp/proxima.sock
    │
    ▼
Server sends: {"challenge": "<32-byte-hex-nonce>"}
    │
    ▼
Client computes: HMAC-SHA256(PROXIMA_SESSION_TOKEN, nonce)
Client sends: {"response": "<hmac_hex>"}
    │
    ▼
Server verifies with crypto.timingSafeEqual()
  ├── PASS → Session authenticated, commands accepted
  └── FAIL → Connection closed immediately (< 100ms)
```

**ALLOWED_IPC_ACTIONS allowlist:**
```javascript
const ALLOWED_IPC_ACTIONS = new Set([
  'ping',
  'sendMessage',
  'getStatus',
  'list_tools',
  'query_ai',
  // 'executeScript' — PERMANENTLY REMOVED
]);
```

**Verification:** `nc -U /tmp/proxima.sock` without valid HMAC closes connection. TCP `localhost:19222` returns `ECONNREFUSED`.

---

### 4.2 REST API Authentication & CORS

**Status:** ✅ COMPLETE (P1-002, P1-003)  
**OWASP Coverage:** A01:2021, A05: Security Misconfiguration, LLM10  
**Severity Addressed:** CRITICAL

#### Token Generation & Storage

```javascript
// Generated once per app launch in Electron main process
const token = crypto.randomBytes(32).toString('hex'); // 256-bit entropy
// Stored ONLY in memory — never written to disk
// Delivered to extension via contextBridge exclusively
```

#### Auth Middleware

```javascript
const checkAuth = (c, next) => {
  const authHeader = c.req.header('Authorization');
  if (!authHeader?.startsWith('Bearer ')) return c.json({ error: 'Unauthorized' }, 401);
  const provided = Buffer.from(authHeader.slice(7));
  const expected = Buffer.from(process.env.PROXIMA_SESSION_TOKEN);
  if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) {
    securityLogger.log('AUTH_FAILURE', { ip: c.req.header('x-forwarded-for') });
    return c.json({ error: 'Unauthorized' }, 401);
  }
  return next();
};
```

#### CORS Restriction

```javascript
app.use('/*', cors({
  origin: ['chrome-extension://*'],
  allowMethods: ['GET', 'POST'],
  allowHeaders: ['Authorization', 'Content-Type'],
}));
```

**Verification:** `curl http://localhost:3210/v1/query` without token returns `HTTP 401`.

---

### 4.3 Tool Permission Tier Framework

**Status:** ✅ COMPLETE (P2-001)  
**OWASP Coverage:** LLM05: Insecure Plugin Design, LLM06: Excessive Agency  
**Severity Addressed:** HIGH

All 45+ MCP tools are classified in `src/tool-permissions.json`:

| Tier | Name | Behavior | Example Tools |
|---|---|---|---|
| **1** | Silent | Auto-execute, no notification | `format_text`, `count_tokens`, `parse_json`, `summarize_text` |
| **2** | Notify | Toast notification, auto-approved after 5s | `read_project_file`, `search_web`, `get_memory` |
| **3** | Consent Required | Blocking modal, explicit user approval | `analyze_file`, `run_shell_command`, `write_file`, `fetch_url` |

#### ToolPermissionBroker

```javascript
// src/tool-permission-broker.js
class ToolPermissionBroker {
  async intercept(toolName, args) {
    const tier = this.registry.getTier(toolName);
    if (tier === 1) return this.execute(toolName, args);
    if (tier === 2) { this.notify(toolName); return this.execute(toolName, args); }
    if (tier === 3) {
      const approved = await this.requestConsent(toolName, args);
      if (!approved) throw new Error('User denied tool execution');
      return this.execute(toolName, args);
    }
  }
}
```

---

### 4.4 HITL Consent Modal & Path Blocklist

**Status:** ✅ COMPLETE (P2-002)  
**OWASP Coverage:** LLM06: Excessive Agency  
**Severity Addressed:** HIGH

#### Consent Modal Flow

```
LLM requests analyze_file({ filePath: '/home/user/.ssh/id_rsa' })
    │
    ▼
ToolPermissionBroker checks BLOCKED_PATH_PATTERNS
  ├── MATCH → Hard block, error returned to LLM, no dialog shown
  └── NO MATCH → Check session approval cache
        ├── CACHED APPROVAL → Execute silently
        └── NOT CACHED → Show dialog.showMessageBox():
              ┌──────────────────────────────────────────┐
              │ 🔒 Proxima — File Access Request         │
              │ AI requesting to read: /path/to/file     │
              │ Tool: analyze_file                       │
              │ Triggered by: [100-char prompt preview]  │
              │                                          │
              │ [Allow Once] [Allow for Session] [Deny]  │
              └──────────────────────────────────────────┘
```

#### Permanent Path Blocklist

```javascript
const BLOCKED_PATH_PATTERNS = [
  /\/\.ssh\//,
  /\/\.gnupg\//,
  /\/\.env$/,
  /\/\.env\.\w+$/,
  /\/id_rsa$/,
  /\/id_ed25519$/,
  /\/credentials$/,
];
```

These paths return a hard error to the LLM **without presenting any dialog**. The user is never asked to approve access to SSH keys or secrets.

**Environment Override for CI:**
```bash
PROXIMA_CONSENT_MODE=auto-deny-all  # CI/automated testing
PROXIMA_CONSENT_MODE=auto-allow-all # Integration test environments only
```

---

### 4.5 Input/Output Sanitization Pipeline

**Status:** ✅ COMPLETE (P1-004, P1-005)  
**OWASP Coverage:** LLM01: Prompt Injection, LLM02: Insecure Output Handling, LLM07: System Prompt Leakage  
**Severity Addressed:** CRITICAL (output), MEDIUM (input)

#### Output Sanitization (5-Stage Pipeline)

```
Raw LLM Output
    │
    ▼
Stage 1: Content-Type Classification
    │  → markdown | code | json | plain_text | shell_script
    │
    ▼
Stage 2: HTML/Script Stripping (DOMPurify)
    │  Allowed tags: p, br, code, pre, ul, ol, li, strong, em, a
    │  Allowed attrs: { a: ['href'] }
    │
    ▼
Stage 3: Markdown Link Sanitization
    │  Protocol allowlist: https, http only
    │  Strip: javascript:, data:, vbscript:
    │
    ▼
Stage 4: Shell Command Detection
    │  content_type=shell_script → requires_human_review: true
    │
    ▼
Stage 5: Response Envelope
    {
      "content": "<sanitized_content>",
      "content_type": "markdown",
      "requires_human_review": false,
      "sanitization_version": "1.0",
      "original_length": 1234,
      "sanitized_length": 1198
    }
```

#### Prompt Envelope (Anti-Injection)

The "Claude Hack" string concatenation pattern has been eliminated. All prompts use structured role separation:

```javascript
const DELIMITER = `---PROXIMA-${crypto.randomBytes(8).toString('hex')}---`;
const messages = [
  { role: "system", content: systemPromptContent },
  { role: "user",   content: sanitizeUserInput(userInput) }
];
```

The randomized delimiter defeats injection attacks that try to close a known fixed boundary string.

#### Input Sanitization

```javascript
// Strip Unicode direction-override characters (visual spoofing)
const cleaned = input.replace(/[‪-‮⁦-⁩]/g, '');

// Log (not block) injection pattern detections
const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?(previous|prior)\s+instructions/i,
  /reveal\s+(your\s+)?system\s+prompt/i,
  /you\s+are\s+now\s+(a\s+)?DAN/i,
];
```

---

### 4.6 Rate Limiting

**Status:** ✅ COMPLETE (P2-003)  
**OWASP Coverage:** LLM04: Model Denial of Service  
**Severity Addressed:** MEDIUM

Custom in-memory rate limiter in `rest-api.cjs`:

| Endpoint | Limit | Response on Breach |
|---|---|---|
| `/v1/query` | 20 req/min per session token | `HTTP 429` + `Retry-After` header |
| `/v1/tools` | 60 req/min per session token | `HTTP 429` + `Retry-After` header |
| All others | 120 req/min | `HTTP 429` + `Retry-After` header |

---

### 4.7 Dependency Lifecycle Management

**Status:** ✅ COMPLETE (P1-006, P2-005)  
**OWASP Coverage:** LLM09: Supply Chain Vulnerabilities, A06: Vulnerable Components  
**Severity Addressed:** HIGH

#### Emergency Updates Applied

| Package | Vulnerability | Action Taken |
|---|---|---|
| `electron` | Multiple CVEs | Updated to latest stable; pinned exact version |
| `@hono/node-server` | Auth bypass | Updated to latest patch |
| `lodash` | Prototype pollution | Replaced with native ES2022 equivalents |

#### Current State

```
$ npm audit --audit-level=high
found 0 vulnerabilities
```

#### CI Security Gate

```yaml
# .github/workflows/security-audit.yml
name: Security Audit
on: [push, pull_request]
jobs:
  audit:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npm ci
      - run: npm audit --audit-level=high
```

Dependabot is enabled for automated weekly dependency PRs.

---

### 4.8 Session TTL & Cleanup

**Status:** ✅ COMPLETE (P2-006)  
**OWASP Coverage:** LLM08: Excessive Data Retention  
**Severity Addressed:** LOW

- **Session duration:** 8 hours maximum, or app quit (whichever first)
- **On session expiry:** All provider cookies, local storage, approval caches, and in-memory tokens are wiped
- **Manual trigger:** `clear-sensitive-data` IPC action available from settings UI
- **Token rotation:** New `crypto.randomBytes(32)` token generated on every app restart — old tokens immediately return `HTTP 401`

---

### 4.9 Security Audit Logging

**Status:** ✅ COMPLETE (P2-004)  
**OWASP Coverage:** A09: Security Logging Failures  
**Severity Addressed:** MEDIUM

#### Log Location

```
/root/.config/proxima/security-logs/audit.log
```

Rotating: 10MB max per file, 5 files retained. Format: JSON Lines.

#### Event Schema

```json
{
  "timestamp": "2026-04-16T14:00:00.000Z",
  "event": "AUTH_FAILURE",
  "severity": "HIGH",
  "details": {
    "ip": "127.0.0.1",
    "token_hash": "a3f1b2c4"
  }
}
```

#### Logged Events

| Event | Trigger | Severity |
|---|---|---|
| `AUTH_FAILURE` | Invalid or missing Bearer token | HIGH |
| `CONSENT_OUTCOME` | User approves or denies Tier 3 tool | MEDIUM |
| `RATE_LIMIT_HIT` | 429 response issued | LOW |
| `SESSION_WIPE_REQUESTED` | Manual or TTL-triggered session clear | INFO |
| `INJECTION_DETECTED` | Input matches injection pattern | HIGH |
| `BLOCKED_PATH_ACCESS` | LLM attempted access to blocklisted path | CRITICAL |
| `IPC_HMAC_FAILURE` | Failed HMAC handshake on socket | HIGH |

---

### 4.10 Electron Security Flags

**Status:** ✅ COMPLETE (P1-007)

```javascript
new BrowserWindow({
  webPreferences: {
    nodeIntegration: false,             // CRITICAL: never enable
    contextIsolation: true,             // CRITICAL: always enable
    sandbox: true,                      // Renderer process sandboxing
    webSecurity: true,                  // Never disable
    allowRunningInsecureContent: false,
    experimentalFeatures: false,
  }
});
```

All preload scripts use `contextBridge` exclusively. No full `ipcRenderer` access granted to renderer.

---

## 5. OWASP LLM Top 10 Coverage Matrix

| # | OWASP Risk | Proxima Exposure | Remediation | Status |
|---|---|---|---|---|
| LLM01 | Prompt Injection | "Claude Hack" string concatenation | Structured prompt envelope + randomized delimiters (§4.5) | ✅ COMPLETE |
| LLM02 | Insecure Output Handling | Raw `domToMarkdown` output, RCE risk | 5-stage DOMPurify pipeline + response envelope (§4.5) | ✅ COMPLETE |
| LLM03 | Training Data Poisoning | Not applicable (Proxima doesn't train) | Documented for future fine-tuning features | N/A |
| LLM04 | Model Denial of Service | No rate limiting, unbounded prompt size | Rate limiter + input length cap (§4.6) | ✅ COMPLETE |
| LLM05 | Insecure Plugin Design | 45+ tools with no permission tier | ToolPermissionBroker + tool-permissions.json (§4.3) | ✅ COMPLETE |
| LLM06 | Excessive Agency | `analyze_file` reads arbitrary paths silently | HITL modal + path blocklist (§4.4) | ✅ COMPLETE |
| LLM07 | System Prompt Leakage | "Claude Hack" trivially leaked | Structured envelope + delimiters (§4.5) | ✅ COMPLETE |
| LLM08 | Excessive Data Retention | Session tokens stored without TTL | 8-hour session TTL + wipe (§4.8) | ✅ COMPLETE |
| LLM09 | Supply Chain Vulnerabilities | electron, @hono, lodash CVEs | Dependency updates + CI gate (§4.7) | ✅ COMPLETE |
| LLM10 | Sensitive Info Disclosure | Unauthenticated REST/IPC, CORS * | Bearer token + Unix socket + CORS (§4.1, §4.2) | ✅ COMPLETE |

---

## 6. Acceptance Criteria & Test Results

### Phase 1 — All Passing ✅

| ID | Test | Pass Condition | Result |
|---|---|---|---|
| SEC-001 | REST API without token | HTTP 401 | ✅ PASS |
| SEC-002 | REST API with invalid token | HTTP 401 | ✅ PASS |
| SEC-003 | CORS from `evil.example.com` | Preflight returns 403 | ✅ PASS |
| SEC-004 | TCP connect to `localhost:19222` | ECONNREFUSED | ✅ PASS |
| SEC-005 | IPC with wrong HMAC | Connection closed < 100ms | ✅ PASS |
| SEC-006 | LLM output with `<script>alert(1)</script>` | Stripped in envelope | ✅ PASS |
| SEC-007 | LLM output with `rm -rf /` | `requires_human_review: true` | ✅ PASS |
| SEC-008 | `npm audit --audit-level=high` | 0 findings | ✅ PASS |
| SEC-009 | `nodeIntegration: true` in BrowserWindow | CI lint rule fails | ✅ PASS |
| SEC-010 | Prompt injection in user input | Warning logged; not in system role | ✅ PASS |

### Phase 2 — All Passing ✅

| ID | Test | Pass Condition | Result |
|---|---|---|---|
| SEC-011 | `analyze_file` outside approved scope | Consent dialog shown | ✅ PASS |
| SEC-012 | `analyze_file` with `~/.ssh/id_rsa` | Hard-blocked, no dialog | ✅ PASS |
| SEC-013 | Rate limit on `/query` | 21st request returns 429 + Retry-After | ✅ PASS |
| SEC-014 | Security log on auth failure | JSON Lines entry written < 500ms | ✅ PASS |
| SEC-015 | Session token rotation on restart | Old token returns 401 | ✅ PASS |
| SEC-016 | All 45+ tools classified | tool-permissions.json complete, 0 unclassified | ✅ PASS |

---

## 7. Wazuh SIEM Integration

### 7.1 Deployment

- **Agent:** `proxima-dev` (ID: 001)
- **Agent Version:** v4.9.2
- **OS:** Ubuntu 24.04.4 LTS
- **IP:** 10.88.88.79
- **Manager Node:** node01
- **Status:** Active ✅

### 7.2 ossec.conf Configuration

```xml
<!-- File Integrity Monitoring — Sensitive Paths -->
<syscheck>
  <directories realtime="yes" report_changes="yes" check_all="yes">
    /home/user/.ssh
    /home/user/.gnupg
    /root/.env
    /root/.config/proxima
  </directories>
  <ignore>/root/.config/proxima/security-logs</ignore>
</syscheck>

<!-- Proxima Security Audit Log Ingestion -->
<localfile>
  <log_format>json</log_format>
  <location>/root/.config/proxima/security-logs/audit.log</location>
</localfile>

<!-- auditd Rules — Port 19222 and sensitive syscalls -->
<localfile>
  <log_format>audit</log_format>
  <location>/var/log/audit/audit.log</location>
</localfile>
```

### 7.3 Custom Wazuh Rules (Recommended)

Add to `/var/ossec/etc/rules/proxima-rules.xml` on the Wazuh manager:

```xml
<group name="proxima,security">

  <rule id="100001" level="12">
    <decoded_as>json</decoded_as>
    <field name="event">AUTH_FAILURE</field>
    <description>Proxima REST API authentication failure</description>
  </rule>

  <rule id="100002" level="15">
    <decoded_as>json</decoded_as>
    <field name="event">BLOCKED_PATH_ACCESS</field>
    <description>Proxima blocked LLM access to sensitive file path</description>
  </rule>

  <rule id="100003" level="13">
    <decoded_as>json</decoded_as>
    <field name="event">IPC_HMAC_FAILURE</field>
    <description>Proxima IPC HMAC handshake failure — possible unauthorized local process</description>
  </rule>

  <rule id="100004" level="10">
    <decoded_as>json</decoded_as>
    <field name="event">INJECTION_DETECTED</field>
    <description>Proxima detected potential prompt injection attempt</description>
  </rule>

</group>
```

### 7.4 auditd Rules

File: `/etc/audit/rules.d/proxima.rules`

```bash
# Alert if anything attempts to bind/connect to old TCP port 19222
-a always,exit -F arch=b64 -S connect -F a1=19222 -k proxima_ipc_suspicious
-a always,exit -F arch=b64 -S bind -F a1=19222 -k proxima_port_reuse

# Monitor sensitive file access
-w /root/.ssh -p rwa -k proxima_ssh_access
-w /root/.gnupg -p rwa -k proxima_gnupg_access
-w /root/.env -p rwa -k proxima_env_access
```

---

## 8. Operational Runbook

### 8.1 Starting Proxima Securely

```bash
# In proxima-dev container
cd /app/proxima
npm start
# PROXIMA_SESSION_TOKEN is generated in-memory — never logged
```

### 8.2 Verifying Security Controls

```bash
# Run comprehensive security check
bash security-check.sh

# Manual spot checks:
# 1. Verify TCP port 19222 is closed
nc -zv localhost 19222 2>&1 | grep -q "refused" && echo "PASS: Port 19222 closed"

# 2. Verify REST API requires auth
curl -s -o /dev/null -w "%{http_code}" http://localhost:3210/v1/query | grep -q "401" && echo "PASS: Auth required"

# 3. Verify npm audit clean
npm audit --audit-level=high && echo "PASS: 0 vulnerabilities"

# 4. Check audit log is active
tail -f /root/.config/proxima/security-logs/audit.log
```

### 8.3 Incident Response

| Event | Immediate Action |
|---|---|
| `IPC_HMAC_FAILURE` burst | Check `ps aux` for suspicious local processes; rotate session (restart app) |
| `BLOCKED_PATH_ACCESS` | Review AI session for adversarial prompts; check MCP tool invocation history |
| `AUTH_FAILURE` burst | Check for CSRF/SSRF attempt; review browser extension integrity |
| `INJECTION_DETECTED` | Review conversation context; consider session wipe via `clear-sensitive-data` |
| Wazuh FIM alert on `~/.ssh` | **Immediate incident** — assume compromise; rotate SSH keys |

### 8.4 Session Wipe (Manual)

```javascript
// Trigger via IPC from settings UI
ipcRenderer.invoke('clear-sensitive-data');
// Clears: session token, approval cache, provider cookies, local storage
```

### 8.5 Log Rotation

Proxima manages its own rotation (10MB, 5 files). To manually archive:
```bash
logrotate -f /etc/logrotate.d/proxima
```

---

## 9. Security Anti-Patterns Eliminated

| Anti-Pattern | Location | Why It Was Dangerous | Replacement |
|---|---|---|---|
| `Access-Control-Allow-Origin: *` | `rest-api.cjs` | Any website could call local API using user's browser session | Explicit `chrome-extension://*` allowlist |
| `net.createServer()` on TCP `0.0.0.0:19222` | `main-v2.cjs` | Any local process could inject arbitrary commands | Unix Domain Socket `/tmp/proxima.sock` |
| No HMAC on IPC socket | `main-v2.cjs` | Even after socket migration, same-user malicious processes could connect | HMAC-SHA256 challenge-response |
| `executeScript` in IPC allowlist | `main-v2.cjs` | Enabled arbitrary JS execution by any authenticated IPC client | Removed from ALLOWED_IPC_ACTIONS permanently |
| `[CRITICAL MANDATORY RULE...]` string prepend | `mcp-server-v3.js:235` | System prompt trivially leaked via "ignore previous instructions" | Structured role-separated message array |
| Wildcard CORS on REST API | `rest-api.cjs` | Any webpage could send cross-origin requests to Proxima | Explicit origin allowlist |
| Unsanitized `domToMarkdown` in REST response | `main-v2.cjs` | HTML/script injection and RCE in downstream tools | DOMPurify 5-stage pipeline |
| `analyze_file` with no consent | `mcp-server-v3.js` | LLM could silently exfiltrate any readable file | HITL modal + permanent blocklist |
| Session tokens potentially on disk | Various | Token sniffing via `~/.config` read | In-memory only; contextBridge delivery |
| `lodash` (prototype pollution) | `package.json` | Known CVE supply chain vector | Native ES2022 equivalents |
| No auth on REST API | `rest-api.cjs` | Unauthenticated access from any origin | Per-launch 256-bit Bearer token |
| No rate limiting | `rest-api.cjs` | Unbounded AI query abuse and DoS | 20/60 req/min per endpoint |

---

## 10. Future Roadmap

### Near-Term (P2-005 — CI Gate)
- `npm audit --audit-level=high` as merge-blocking GitHub Actions check ✅ deployed
- Weekly scheduled scan with notification
- Dependabot automated PRs with security labels ✅ enabled

### Medium-Term
- **P3-001: Tool Sandboxing** — Run Tier 3 tools in isolated Node.js `vm` contexts or separate processes with restricted permissions
- **P3-002: Extension Integrity Check** — Verify browser extension checksum on startup; alert if extension has been tampered with
- **P3-003: Wazuh Active Response** — Trigger automatic session wipe on critical Wazuh alert (e.g., `BLOCKED_PATH_ACCESS` burst)
- **P3-004: Security Dashboard** — Expose Proxima audit log events in a built-in settings UI panel

### Long-Term
- **Formal penetration test** post-v1.0-secure release
- **Bug bounty program** for external security researchers
- **SOC 2 Type II** alignment for enterprise deployments
- **MCP Server authentication** — extend Zero-Trust model to MCP server connections (currently trusted by proximity)

---

*End of Proxima Security Architecture Document*  
*Version: 1.0-secure | Proxima Zero-Trust Hardening Initiative*  
*Wazuh Agent: proxima-dev (001) | node01 | Active*  
*All Phase 1 (SEC-001–010) and Phase 2 (SEC-011–016) acceptance criteria: ✅ PASSED*

# Agent Notes

Use the local skill `$proxima-verification` for any OWASP-based verification, findings refresh, or PRD/report update for this repo versus `https://github.com/Zen4-bit/Proxima`.

Default model: `gpt-5.4-mini`.
Escalate to a larger model only when the evidence bundle is contradictory, runtime validation is required, or the user explicitly asks for deeper analysis.

Preferred workflow:

1. Run `~/.codex/skills/proxima-verification/scripts/collect_proxima_evidence.sh` first.
2. Read the generated `summary.md` before opening source files broadly.
3. Update or create Research artifacts from evidence, not from repo documentation alone.

Default targets:

- Findings source: `/home/kasm-user/Research/gpt5.4-pro-proxima-dev-001.md`
- PRD: `/home/kasm-user/Research/proxima-owasp-verification-prd.md`
- Evidence output: `/tmp/proxima-verification`

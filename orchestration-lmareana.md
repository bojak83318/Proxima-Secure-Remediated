# Orchestration: LM Arena Integration for Proxima

- Status: Plan only
- Date: 2026-04-17
- Main-agent pattern: `main-loop`
- Sub-agent pattern: `sub-mini`
- Sub-agent model: `gpt-5.4-mini`
- Source PRD: [PRD-lmarena-provider-integration.md](/home/kasm-user/Proxima-Secure-Remediated/PRD-lmarena-provider-integration.md)

## Purpose

This document defines the orchestration plan for integrating LM Arena into Proxima as a first-class provider, exposed like Gemini chat, without executing the work yet.

The plan keeps architecture, branch strategy, acceptance gating, and go or no-go decisions in the main agent. Sub-agents are limited to narrow slices with disjoint ownership and local verification only.

## Main Agent

- Model: current orchestrator session
- Role:
  - own PRD interpretation
  - choose the active PRD path
  - make blocking architecture decisions
  - define slice boundaries
  - review evidence
  - classify failures
  - decide branch progression
  - run acceptance validation
- Constraints:
  - no sub-agent makes architecture decisions
  - no sub-agent makes rollout decisions
  - no sub-agent marks a PRD path complete without evidence accepted by the main agent

## Sub-Agents

- Model: `gpt-5.4-mini`
- Role:
  - one narrow slice per agent
  - one write scope per slice
  - local verification for that slice only
- Stop rule:
  - stop on slice success
  - or stop after 3 real slice failures logged

## Main-Agent Inputs

The main agent reads first:

- [PRD-lmarena-provider-integration.md](/home/kasm-user/Proxima-Secure-Remediated/PRD-lmarena-provider-integration.md)
- [README.md](/home/kasm-user/Proxima-Secure-Remediated/README.md)
- [src/mcp-server-v3.js](/home/kasm-user/Proxima-Secure-Remediated/src/mcp-server-v3.js)
- [electron/browser-manager.cjs](/home/kasm-user/Proxima-Secure-Remediated/electron/browser-manager.cjs)
- [electron/provider-preload.cjs](/home/kasm-user/Proxima-Secure-Remediated/electron/provider-preload.cjs)
- [src/enabled-providers.example.json](/home/kasm-user/Proxima-Secure-Remediated/src/enabled-providers.example.json)

The main agent extracts:

- objective
- acceptance criteria
- primary path
- fallback paths
- hard stop conditions

## Sub-Agent Inputs

Each sub-agent receives only:

- slice objective
- exact owned files
- explicit do-not-touch files
- validation command or validation check
- failure logging format
- stop condition

## PRD Objective

Integrate LM Arena into Proxima as a first-class provider, exposed like Gemini chat, with two release branches:

- assisted branch
- fully automated branch

The key unresolved runtime question is whether Direct Mode exposes `Opus 4.6` in the target environment and whether that selector is stable enough for automation.

## Acceptance Criteria Snapshot

The main agent must treat these as the stop conditions:

- LM Arena is represented as a provider, not an internal special mode.
- LM Arena access is classified as Direct Mode, Battle Mode, or unsupported.
- Assisted branch has a documented and working supported flow.
- Fully automated branch has a documented working flow or an explicit defer decision.
- The `Opus 4.6` path is classified as available, unavailable, or unstable.
- Existing providers do not regress.
- The runtime does not silently fall back from Direct Mode to Battle Mode.

## PRD Paths

### Primary Path

Add LM Arena as a provider entry in the same abstraction layer as existing providers, then land the assisted branch first, then decide whether the fully automated branch is viable from runtime evidence.

### Fallback Path A

Keep LM Arena provider registration and assisted support, but explicitly defer the fully automated branch if Direct Mode or model selectors are unstable.

### Fallback Path B

Keep all implementation work behind a disabled or experimental provider flag if runtime evidence is incomplete but the code path is structurally sound.

### Hard Stop Conditions

- LM Arena integration would require unsupported bypass behavior.
- Direct Mode cannot be reliably identified.
- The automation path depends on brittle selectors with no failure-closed behavior.
- Existing provider routing regresses.
- The target runtime does not expose a defensible supported access path.

## Blocking Decisions The Main Agent Must Make First

- Confirm LM Arena is a provider entry, not a model family and not a provider mode.
- Confirm branch strategy:
  - assisted branch first
  - automated branch gated by runtime proof
- Confirm alias policy for API-facing model names.
- Confirm what runtime signals count as Direct Mode proof.
- Confirm what file boundaries map cleanly to provider registration, routing, runtime automation, and docs.

## Slice Boundaries

The recommended slice pattern is:

1. config and provider registration
2. routing and alias handling
3. runtime automation path
4. documentation and evidence artifacts
5. main-agent integration review and acceptance gate

## Concrete Slice Plan

### Slice A: Provider Registration

- Objective:
  - add LM Arena to the provider surface and enabled-provider flow
- Owned files:
  - [src/enabled-providers.example.json](/home/kasm-user/Proxima-Secure-Remediated/src/enabled-providers.example.json)
  - [README.md](/home/kasm-user/Proxima-Secure-Remediated/README.md)
- Do not touch:
  - `src/mcp-server-v3.js`
  - `electron/browser-manager.cjs`
  - `electron/provider-preload.cjs`
- Validation:
  - config file parses
  - docs reflect LM Arena as a provider beside current providers
- Expected result:
  - LM Arena is visible as a named provider in docs and sample config

### Slice B: Routing and Alias Handling

- Objective:
  - extend provider resolution and model alias handling for LM Arena
- Owned files:
  - [src/mcp-server-v3.js](/home/kasm-user/Proxima-Secure-Remediated/src/mcp-server-v3.js)
- Do not touch:
  - `README.md`
  - `electron/browser-manager.cjs`
  - `electron/provider-preload.cjs`
- Validation:
  - local syntax check for `src/mcp-server-v3.js`
  - provider enablement logic recognizes LM Arena
  - aliases resolve without affecting existing providers
- Expected result:
  - LM Arena can be addressed like other providers at the routing layer

### Slice C: Assisted Runtime Path

- Objective:
  - define or implement minimal runtime hooks for assisted LM Arena support
- Owned files:
  - [electron/browser-manager.cjs](/home/kasm-user/Proxima-Secure-Remediated/electron/browser-manager.cjs)
  - [electron/provider-preload.cjs](/home/kasm-user/Proxima-Secure-Remediated/electron/provider-preload.cjs)
- Do not touch:
  - `src/mcp-server-v3.js`
  - `README.md`
- Validation:
  - local syntax checks for edited Electron files
  - runtime instrumentation distinguishes Direct Mode from Battle Mode
  - failure path does not silently fall back
- Expected result:
  - Proxima can verify or guide LM Arena Direct Mode for assisted use

### Slice D: Automated Runtime Path

- Objective:
  - add guarded automation for Direct Mode and model selection only if selectors are stable
- Owned files:
  - [electron/browser-manager.cjs](/home/kasm-user/Proxima-Secure-Remediated/electron/browser-manager.cjs)
- Do not touch:
  - `src/mcp-server-v3.js`
  - `README.md`
  - `src/enabled-providers.example.json`
- Validation:
  - local syntax check
  - automation exits cleanly when Direct Mode or preferred model is missing
  - explicit evidence of selector stability or explicit defer result
- Expected result:
  - automated branch is either proven viable or explicitly gated off

### Slice E: Docs and Evidence

- Objective:
  - document supported behavior, constraints, and evidence classification
- Owned files:
  - [PRD-lmarena-provider-integration.md](/home/kasm-user/Proxima-Secure-Remediated/PRD-lmarena-provider-integration.md)
  - [AGENTS.md](/home/kasm-user/Proxima-Secure-Remediated/AGENTS.md)
- Do not touch:
  - runtime code files
- Validation:
  - docs align with actual implemented branch status
  - docs state assisted and automated status separately
- Expected result:
  - evidence-backed documentation with no unsupported claims

## Suggested Sub-Agent Assignment

### Worker A

- Slice: Provider registration
- Ownership:
  - `src/enabled-providers.example.json`
  - `README.md`

### Worker B

- Slice: Routing and alias handling
- Ownership:
  - `src/mcp-server-v3.js`

### Worker C

- Slice: Assisted runtime path
- Ownership:
  - `electron/browser-manager.cjs`
  - `electron/provider-preload.cjs`

### Worker D

- Slice: Docs and evidence
- Ownership:
  - `PRD-lmarena-provider-integration.md`
  - `AGENTS.md`

The automated runtime path should only be assigned after the main agent reviews the assisted-branch evidence.

## Sub-Agent Contract

For every `gpt-5.4-mini` worker:

- own exactly one slice
- touch only listed files
- do not change global architecture
- do not mark checklist items complete without evidence
- log:
  - timestamp
  - PRD path
  - slice name
  - files touched
  - commands run
  - result
  - error text or success evidence
  - next hypothesis

## Failure Rules

Counts toward the 3-failure limit:

- compile or runtime break caused by the slice
- failing tests caused by the slice
- unsupported provider API behavior discovered by the slice
- selector or DOM instability discovered by the slice

Does not count:

- bad SSH quoting
- wrong working directory
- malformed wrapper command
- orchestrator prompt error
- interrupted command construction

## Validation Guidance

Per-slice validation should stay narrow and local:

- JSON parse for provider config
- syntax checks for Node and Electron files
- targeted provider-resolution checks
- targeted runtime evidence collection for mode detection

Acceptance validation remains main-agent work and should happen only after enough slices land.

## Checkpoint Policy

Every 15 minutes, the main agent should:

- check disk pressure
- create a useful git checkpoint if the current state is worth preserving
- stop or drain risky processes first if storage is trending unsafe

## Main-Agent Prompt Template

- Objective: one concrete slice
- Owned files: exact paths
- Do not touch: all non-owned files
- Validation: exact command or check
- Stop when: slice passes or 3 real failures occur
- Return: changed files, evidence, unresolved blockers

## Main-Agent Output For Each Pass

- current PRD path
- active sub-agents and owned files
- what succeeded
- what failed
- whether each failure counts
- next steering decision
- remaining PRD paths

## Execution Order

1. Main agent reads the PRD and current provider entry points.
2. Main agent decides alias policy, Direct Mode proof signals, and branch strategy.
3. Worker A lands provider registration.
4. Worker B lands routing and alias handling.
5. Worker C lands assisted runtime path.
6. Main agent reviews evidence and decides whether automated branch work is justified.
7. If justified, a new worker takes the automated runtime slice in `electron/browser-manager.cjs`.
8. Worker D updates docs and evidence only after branch status is known.
9. Main agent runs acceptance review and decides continue, revise, or stop.

## Expected First Main-Loop Pass

- Active path:
  - assisted branch first
- Active workers:
  - provider registration
  - routing and alias handling
  - assisted runtime path
- Deferred:
  - automated runtime path
- Main-agent decision target:
  - whether assisted support can be landed without waiting on full automation proof

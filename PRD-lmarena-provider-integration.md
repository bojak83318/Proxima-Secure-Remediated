# PRD: LM Arena Provider Integration for Proxima

- Status: Draft
- Owner: Proxima Engineering
- Date: 2026-04-17
- Target system or model: Proxima local AI gateway and provider-routing stack
- Execution environment: Proxima desktop runtime plus browser-session-backed provider access

## Background

Proxima is currently positioned as a local AI gateway that routes requests through authenticated browser sessions to providers such as ChatGPT, Claude, Gemini, and Perplexity. The accessible repository documents this provider model in [README.md](/home/kasm-user/Proxima-Secure-Remediated/README.md) and the current provider configuration shape in [enabled-providers.example.json](/home/kasm-user/Proxima-Secure-Remediated/src/enabled-providers.example.json).

The requested next step is to incorporate LM Arena as part of Proxima as a first-class provider in the same product category as Gemini chat. This is not a special internal mode and not a model family hidden under another provider. It is an explicit provider choice in the routing and model-selection surface.

The user-provided product assumption is that, for the intended use case, selecting Direct Mode rather than random battle mode allows conversational access without an API key or paid subscription, and that this should be treated as true for product planning. The unresolved technical question is narrower: whether the target runtime actually exposes Opus 4.6 in Direct Mode, and under what session or UI conditions that selection remains available and stable enough for Proxima automation.

The current state is insufficient because Proxima has no explicit LM Arena provider implementation in the accessible tree, no routing or model-alias entry for LM Arena, and no formal PRD describing how such a provider should be integrated or verified.

## Objective

Add LM Arena as a supported Proxima provider path, exposed to the user like Gemini chat, with two release branches:

- assisted LM Arena support, where Proxima helps the user route into the right session and mode but still depends on some user-driven setup or confirmation
- fully automated LM Arena support, where Proxima can drive the supported LM Arena path end to end if the runtime proves stable enough

The end state is a Proxima integration that can route LM Arena requests through a clearly defined provider boundary, with verified Direct Mode behavior, documented model-selection semantics, and no regression to existing providers or local security boundaries.

## Problem Statement

Proxima currently routes through provider-specific browser sessions and model aliases for a fixed provider set. LM Arena differs from the existing providers because it exposes both Battle Mode and Direct Mode, and the actual access semantics depend on how the user reaches the model selector, which model is selectable, and whether that selector remains stable enough for automation.

The product decisions are already made:

- LM Arena will be represented as a first-class provider
- Proxima should expose it like Gemini chat, as a normal model-selection target in the provider list
- the first release should support both an assisted branch and a fully automated branch

The remaining technical problem is to turn those product decisions into an honest integration contract without embedding brittle automation or making unsupported claims about model availability. In particular, the implementation must determine whether Opus 4.6 is actually selectable in Direct Mode in the target environment and whether that path is stable enough to support the automated branch.

## Goals

- Add a formal LM Arena provider decision to Proxima’s routing model.
- Expose LM Arena in the product like other named chat providers, especially Gemini.
- Verify whether LM Arena Direct Mode can be used in the target environment without breaking the existing Proxima session model.
- Distinguish Battle Mode from Direct Mode in product behavior and documentation.
- Verify whether the target model-selection path, including Opus 4.6 if present, is stable enough for automated use.
- Deliver an assisted branch and a fully automated branch with separate acceptance gates.
- Preserve existing provider flows and local security controls.
- Record the exact conditions under which Direct Mode access and model selection are supported.

## Non-Goals

- Building a general web-scraping stack for unrelated sites.
- Replacing current provider integrations such as ChatGPT, Claude, Gemini, or Perplexity.
- Integrating battle-mode voting as the primary product path unless that is explicitly required later.
- Changing Proxima’s core security posture or local-only architecture.
- Reframing LM Arena as anything other than a first-class provider in this PRD.

## Scope

### In Scope

- LM Arena provider selection and routing design.
- Direct Mode versus Battle Mode behavior classification.
- Browser-session integration strategy for LM Arena access.
- Provider exposure in UI and API surfaces alongside the existing providers.
- Model aliasing or selection rules for LM Arena models.
- Validation of any model-specific direct route, including the user’s suggested Opus 4.6 path if it exists in the target runtime.
- Assisted branch design.
- Fully automated branch design.
- Provider configuration updates if LM Arena becomes a supported provider.
- Documentation and user-facing guidance for the supported access mode.

### Out of Scope

- Reverse-engineering or bypassing authentication, paywalls, or platform restrictions.
- Unverified automation that relies on hidden UI shortcuts or unstable DOM assumptions.
- Unrelated provider architecture refactors.
- Battle Mode feature work beyond whatever is needed to avoid routing into it accidentally.

## Assumptions

- The target Proxima deployment has a live LM Arena session available for testing or validation.
- LM Arena Direct Mode is a real supported mode, but its exact model-selection semantics still need runtime confirmation.
- For the intended use case, the no-key and no-subscription claim is accepted as a planning assumption rather than the item under dispute.
- The unresolved validation item is whether Opus 4.6 is actually exposed in Direct Mode in the target environment and whether that route is stable.
- Proxima can support an additional provider or routing branch without breaking the current provider abstraction.
- The deployment environment can observe browser-session behavior and provider responses for verification.
- The current live target environment is the `proxima-dev` Incus instance on `dn577`, where `/root/Proxima` contains the active codebase under test.

## Requirements

### Functional Requirements

- `FR-1`: Proxima must expose LM Arena as a first-class provider entry, comparable to Gemini chat in product positioning and selection flow.
- `FR-2`: The integration must distinguish LM Arena Battle Mode from Direct Mode in behavior, routing, and documentation.
- `FR-3`: The assisted branch must provide a stable user-guided path to LM Arena Direct Mode without relying on anonymous battle rotation.
- `FR-4`: The fully automated branch must provide a stable automation path to the supported LM Arena Direct Mode flow if runtime validation proves that feasible.
- `FR-5`: The system must expose a model-selection strategy for LM Arena that is explicit, testable, and consistent with the provider abstraction already used for ChatGPT, Claude, Gemini, and Perplexity.
- `FR-6`: The routing path must preserve existing provider behavior for current users.
- `FR-7`: Any browser-session automation required for LM Arena must remain within Proxima’s local-session model and should not leak credentials or cross-provider state.
- `FR-8`: If Opus 4.6 is not exposed in Direct Mode, or is not stable enough to automate, Proxima must fail closed for that model path and document the limitation rather than silently falling back to unsupported behavior.
- `FR-9`: The product must support two documented release branches: assisted and fully automated.

### Non-Functional Requirements

- Reproducibility: The LM Arena path must be deterministic enough to validate on a fixed host/session.
- Safety: The integration must not rely on unsupported bypass behavior or hide fallback behavior from the user.
- Observability: The product must log whether LM Arena is being accessed via Battle Mode or Direct Mode.
- Compatibility: Existing provider routing, auth handling, and local security assumptions must remain intact.
- Rollback behavior: LM Arena support must be removable or disableable without affecting other providers.
- Branch isolation: Assisted support and fully automated support must have separate enablement controls so the automated branch can be disabled independently.

## Technical Approach

The preferred path is to treat LM Arena as a separate provider entry added to the existing provider abstraction, exposed to the user like Gemini chat. The implementation should not model LM Arena as a hidden mode under another provider and should not depend on Battle Mode as the normal route.

The design should implement two branches against the same provider contract:

- assisted branch:
  - lets the user select LM Arena as a provider
  - guides or verifies that the browser session is in Direct Mode
  - uses lightweight automation only where the DOM path is stable
  - tolerates a user confirmation step if model selection cannot yet be made deterministic
- fully automated branch:
  - drives the LM Arena provider flow end to end
  - verifies Direct Mode before sending the prompt
  - selects the supported target model automatically if that selector is stable
  - exits cleanly if the runtime does not expose the required model or mode

The implementation must provide a testable access path that can validate:

- whether Direct Mode is available,
- which models are selectable,
- whether the selected model behaves consistently across sessions,
- whether Opus 4.6 is actually exposed in Direct Mode,
- and whether the desired conversational access is actually present.

If the target environment exposes Opus 4.6 through Direct Mode, that can become the supported route. If not, the product must record the limitation and keep the integration honest.

## Milestones

### Milestone 1

- Objective: Lock the provider contract and validate the target runtime.
- Outputs:
  - LM Arena provider contract
  - Direct Mode versus Battle Mode classification
  - runtime evidence from `proxima-dev`
  - explicit statement of what is verified versus assumed
- Exit criteria:
  - LM Arena can be described unambiguously as a first-class provider
  - the availability status of Opus 4.6 in Direct Mode is recorded

### Milestone 2

- Objective: Define the assisted branch.
- Outputs:
  - provider entries and aliases
  - assisted-flow routing behavior
  - session and mode verification behavior
  - documentation updates
- Exit criteria:
  - LM Arena can be selected through the intended Proxima flow with assisted support

### Milestone 3

- Objective: Define the fully automated branch.
- Outputs:
  - automated mode and model selection behavior
  - failure-closed behavior for unstable selectors
  - automation-specific observability requirements
- Exit criteria:
  - the automated branch has a precise go or no-go decision based on runtime evidence

### Milestone 4

- Objective: Validate runtime behavior and safety.
- Outputs:
  - Direct Mode versus Battle Mode proof
  - model-selection verification
  - branch-specific acceptance results
  - access-condition classification for the target environment
- Exit criteria:
  - supported assisted behavior is proven with runtime evidence
  - supported automated behavior is either proven or explicitly deferred
  - unsupported behavior is explicitly rejected or documented

## Acceptance Criteria

- Proxima has a clear, documented LM Arena provider decision.
- LM Arena access is classified as Direct Mode, Battle Mode, or unsupported.
- LM Arena is exposed in product language and configuration like another provider, not as an internal special case.
- The assisted branch has a documented supported flow and failure behavior.
- The fully automated branch has a documented supported flow or an explicit defer decision.
- If Direct Mode is supported, the selected model path is verifiable and repeatable.
- The Opus 4.6 path is explicitly classified as available, unavailable, or unstable in the target environment.
- Existing provider behavior remains unchanged.
- The integration does not silently fall back from Direct Mode to Battle Mode.

## Rollout or Exit Decision

### Exit Decision

- Continue:
  - LM Arena behavior is verified and can be integrated cleanly into Proxima’s provider model, with at least the assisted branch passing.
- Revise:
  - LM Arena exists in the target environment, but the automated branch is not yet stable or the model-selection strategy needs adjustment.
- Stop:
  - The integration would require unsupported bypass behavior, unstable automation, or claims that cannot be proven legitimately.

Evidence required for the decision:

- current runtime behavior,
- provider selection evidence,
- Direct Mode versus Battle Mode classification,
- branch-specific assisted versus automated results,
- and a clear availability result for Opus 4.6 in Direct Mode.

## Risks and Mitigations

- Risk: LM Arena model selection changes frequently.
  - Impact: Automation drift and broken provider behavior.
  - Mitigation: Keep selection logic narrow, observable, and easy to disable.
- Risk: Battle Mode and Direct Mode get conflated.
  - Impact: Product confusion and invalid integration assumptions.
  - Mitigation: Model the two modes separately and refuse to infer one from the other.
- Risk: Assisted support works but the fully automated branch is too brittle for production.
  - Impact: Overengineering or false launch confidence.
  - Mitigation: Ship the assisted branch independently and gate the automated branch on stricter runtime evidence.
- Risk: Opus 4.6 is not consistently exposed in Direct Mode.
  - Impact: The desired default route cannot be implemented as planned.
  - Mitigation: Make model support explicit, fail closed, and allow LM Arena provider support without promising that specific model.
- Risk: Adding LM Arena weakens the provider abstraction or security model.
  - Impact: Regressions across all providers.
  - Mitigation: Isolate LM Arena support behind a dedicated provider/mode boundary.

## Dependencies

- Proxima provider and routing code in [README.md](/home/kasm-user/Proxima-Secure-Remediated/README.md) and [src/mcp-server-v3.js](/home/kasm-user/Proxima-Secure-Remediated/src/mcp-server-v3.js)
- A live LM Arena session or valid testing access in the target environment
- Current LM Arena public documentation for Direct Mode and Battle Mode
- The actual `proxima-dev` environment on `dn577`, accessed through `incus exec proxima-dev -- bash`, for verification of the live runtime

## Open Questions

- Does the target environment actually expose Opus 4.6 in Direct Mode, and if so, under what conditions?
- Which LM Arena aliases should Proxima accept at the API layer in addition to the provider name itself?
- What exact browser/session signals should Proxima use to prove it is in Direct Mode before sending a request?
- What should the automated branch do when Direct Mode exists but the preferred model is not present in the selector?

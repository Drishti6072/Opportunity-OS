# Technical Architecture — Opportunity OS

## 1. Design Philosophy
Opportunity OS runs its entire multi-agent graph **client-side in the browser** using zero-dependency ES modules. No custom backend is required for orchestration, keeping deployment pure static HTTPS hosting with CORS.

## 2. Two-Site Interoperability Topology

```text
[ Student Browser ]
        │
        ▼
┌────────────────────────────────────┐        CORS + Consent Gate        ┌─────────────────────────────────────┐
│  Opportunity OS (:4173)            │ ────────────────────────────────► │  Opportunity Exchange (:4174)       │
│  • agent-manifest.json             │  1. GET agent-manifest.json       │  • agent-manifest.json              │
│  • network/agent-network.json      │  2. GET network/agent-network.json│  • network/agent-network.json       │
│  • runtime/agent-runtime.js        │  3. import(runtime/agent-runtime) │  • runtime/agent-runtime.js         │
│  • 7 specialised browser agents    │     (or Data-Only Safe Mode JSON) │  • data/opportunities.json          │
│  • private localStorage profile    │ ◄──────────────────────────────── │  • 4 provider agents                │
│  • sessionStorage visitor API key  │     Sanitized untrusted JSON      │    (no auth, no PII accepted)       │
└────────────────────────────────────┘                                   └─────────────────────────────────────┘
```

## 3. Security & Trust Boundaries
1. **Explicit Consent Gate:** `opportunity_scout` pauses before sending any HTTP request to an external origin until the user explicitly chooses `Allow Once` or `Allow for Session`. `Deny` skips the peer cleanly.
2. **Same-Origin Manifest Enforcement:** `peer-client.js` rejects any peer manifest whose `networkUrl`, `runtimeUrl`, or `dataUrl` resolves to a different origin than the manifest URL itself.
3. **Zero Credential Leakage:** All peer requests use `credentials: 'omit'` and send only sanitized query keywords. Visitor API keys stay in `sessionStorage` by default (opt-in `localStorage`) and are stripped before exporting data or saving main state.
4. **Untrusted Peer Output Sanitization:** `schemas.js` strips HTML/script tags, validates URLs (`http:` / `https:` / relative only), validates dates, clamps effort values, and enforces verification status enums (`verified`, `demonstration`, `unverified`).
5. **Data-Only Safe Mode:** Visitors can toggle off dynamic cross-origin ES module execution in Settings so Opportunity OS fetches peer JSON catalogs directly and filters locally.
6. **Bounded Execution:** `runOpportunityOrchestrator` enforces configurable `maxSteps`, `maxDelegations`, and `timeoutMs`.
7. **Human-in-the-Loop Actions:** Applications are never automatically submitted; marking an item `Applied` requires an explicit confirmation prompt.

## 4. Dual Execution Engine
- **Local Rule-Based Engine (Default):** Runs the full 7-agent graph deterministically with zero API key needed — ideal for offline demos and judge testing.
- **Visitor-Configured OpenAI-Compatible LLM Mode:** Accepts any OpenAI-compatible endpoint (`OpenAI`, `OpenRouter`, `Groq`, `Ollama`, or custom URL) + visitor-owned API key + model to synthesize grounded natural-language briefings strictly over verified tool outputs.

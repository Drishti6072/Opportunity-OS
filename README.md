# Opportunity OS + Opportunity Exchange
### Open Agentic Web Platform — Cognizant Open Agentic Web Challenge 2027

> **"Never miss an opportunity that could change your future."**

Opportunity OS is a browser-executed, multi-agent web platform that helps students discover, evaluate, rank, prepare, and track career-building opportunities across independent Open Agentic Web provider networks.

To prove genuine cross-site interoperability rather than mocked responses, this repository ships **two independent open agentic websites**:

1. **`opportunity-os/`** (default `http://localhost:4173`) — Personal opportunity intelligence platform with **7 specialised agents** coordinated by `opportunity_orchestrator`.
2. **`opportunity-exchange/`** (default `http://localhost:4174`) — Independent opportunity-provider agent network with **4 specialised agents** publishing public demonstration listings over CORS.

---

## Important Honesty & Conformance Status Notice

- **Official repository access:** During initial scaffolding in this offline sandbox, cloning `https://github.com/cognizant-ai-labs/agentic-web` was unavailable. Accordingly, this project implements a clean, zero-dependency, browser-compatible Open Agentic Web structure (`agent-manifest.json`, resolved `network/agent-network.json`, browser ES-module runtime, CORS headers, consent-gated cross-origin peer loading, visitor-owned API keys, and bounded execution).
- **Stage One conformance:** Do **not** claim official Stage One compliance until you run the official checker from `cognizant-ai-labs/agentic-web`:
  ```bash
  node /path/to/agentic-web/conformance/check_site.mjs http://localhost:4173
  node /path/to/agentic-web/conformance/check_site.mjs http://localhost:4174
  ```
  If the official spec expects any renamed manifest/network keys or runtime exports, adapt `agent-manifest.json`, `network/agent-network.json`, and `runtime/agent-runtime.js` directly against the official starter template.
- **Demonstration data:** Every listing in `opportunity-os/data/demo-opportunities.json` and `opportunity-exchange/data/opportunities.json` is **explicitly labeled as demonstration data** (`verificationStatus: "demonstration"` or `"unverified"`). No fictional deadlines, prizes, or external URLs are presented as verified real-world opportunities.

---

## Quick Start (Zero Dependencies — Node.js 22+)

```bash
# 1. Start BOTH independent origins with CORS enabled
node scripts/serve.mjs

# 2. Run local structural validation
node scripts/check_conformance.mjs
```

Then open:
- **Opportunity OS:** http://localhost:4173
- **Opportunity Exchange (Peer Provider):** http://localhost:4174

### Try the Real Cross-Site Interoperability Demo
1. On Opportunity OS (`localhost:4173`), click **Load Demo Profile**.
2. Go to **AI Command Centre**.
3. Click **"Find suitable AI hackathons (Peer Demo)"**.
4. Watch `opportunity_orchestrator` delegate to `opportunity_scout`.
5. Scout finds `0` exact local matches and pauses with an **External Agent Network Consent Card** asking permission to contact `http://localhost:4174`.
6. Click **Allow for Session & Query** (or **Allow Once**).
7. Opportunity OS performs **real cross-origin CORS fetches** to `http://localhost:4174/agent-manifest.json`, `http://localhost:4174/network/agent-network.json`, and dynamically loads `http://localhost:4174/runtime/agent-runtime.js` (or fetches JSON only in **Data-Only Safe Mode**).
8. `exchange_concierge` delegates to `catalog_search_agent`, returns structured demonstration AI hackathons, `opportunity_scout` sanitizes & deduplicates them, `eligibility_agent` evaluates every stated rule honestly, and `opportunity_strategist` ranks all results with facts separated from subjective recommendations.

---

## The 7 Specialised Agents (Opportunity OS)

| Agent | Responsibility |
| --- | --- |
| `opportunity_orchestrator` | Front-facing coordinator; decomposes requests, delegates, enforces bounds, optional visitor-configured OpenAI-compatible LLM synthesis. |
| `opportunity_scout` | Searches local dataset & consent-gated peer agent networks, deduplicates listings, preserves source & verification status. |
| `student_profile_agent` | Reads private browser-local profile, computes completeness & skill gaps across target opportunities. |
| `eligibility_agent` | Deterministic evaluator producing strictly `Eligible`, `Possibly Eligible`, `Ineligible`, or `Insufficient Information` without assuming missing fields. |
| `opportunity_strategist` | Ranks opportunities on Relevance, Eligibility, Learning Value, Career Impact & Deadline Urgency; separates facts from advice. |
| `application_prep_agent` | Builds checklists & grounded draft outlines using explicit `[PLACEHOLDER]` tags (never fabricates achievements or auto-submits). |
| `deadline_progress_agent` | Tracks statuses (`Interested`, `Preparing`, `Applied`, `Shortlisted`, `Rejected`, `Completed`) and active-session urgent deadline reminders. |

## All 9 Pages

1. **Landing Page** — Positioning, live network topology diagram, demo entry.
2. **Onboarding** — 3-step student profile wizard.
3. **Personal Dashboard** — Stats, eligibility distribution bar, reminders, skill gaps, top recommendations.
4. **Opportunity Explorer** — Search, category/eligibility/deadline/source filters, fit/deadline sorting, detail slide-over drawer.
5. **AI Command Centre** — Natural language orchestrator chat, consent cards, peer execution badges, structured recommendation cards, live delegation trace panel.
6. **My Applications** — Status tabs + Application Preparation Workspace with checklist & non-fabricated draft editor.
7. **Student Profile** — Editable academics, skills, interests, goals, experience, projects & live skill-gap analysis.
8. **Agent Network Explorer** — Interactive SVG node graph, agent schemas, peer manifest CORS inspector, connect custom peer URLs.
9. **Settings & Privacy** — Visitor LLM provider/API key config (`sessionStorage` by default), execution bounds, Data-Only Safe Mode, per-origin consent manager, JSON export & clear-data reset.

---

## Deployment Guide (Public HTTPS with CORS)

Deploy `opportunity-os/` and `opportunity-exchange/` as **two separate static sites** (e.g., Netlify, Cloudflare Pages, or Vercel):
1. Both directories include a `_headers` file enabling `Access-Control-Allow-Origin: *` for `agent-manifest.json`, `/network/*`, `/runtime/*`, and `/data/*`.
2. After deploying Opportunity Exchange to its HTTPS URL (e.g., `https://exchange.example.app`), update `opportunity-os/js/store.js` (`DEFAULT_PEERS`), `opportunity-os/agent-manifest.json`, and `opportunity-os/network/agent-network.json` to reference `https://exchange.example.app/agent-manifest.json`.
3. Note: Never place API keys in either deployed directory.

See [docs/architecture.md](./docs/architecture.md) and [docs/demo-script.md](./docs/demo-script.md) for architecture details and the under-2-minute video script.

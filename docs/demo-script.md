# Video Demonstration Script (< 2 Minutes)

**Target length:** 1 min 50 sec  
**Setup before recording:** Run `node scripts/serve.mjs`, open `http://localhost:4173` (Opportunity OS) in Tab 1 and `http://localhost:4174` (Opportunity Exchange) in Tab 2. Keep DevTools **Network** tab open (filtered by `Fetch/XHR` & `JS`) to visually prove live cross-origin calls!

---

### 0:00 – 0:18 | The Problem & Vision
- **Visual:** Opportunity OS Landing Page (`localhost:4173`).
- **Voiceover:** “Students waste hours jumping across disconnected portals, missing deadlines or applying to opportunities they don’t qualify for. Opportunity OS flips that into an open agentic web platform: describe your ambitions once, and seven specialised browser agents work together to discover, evaluate, rank, and prepare your applications.”

### 0:18 – 0:36 | Independent Sites & Open Manifests
- **Visual:** Click **Load Demo Profile** → briefly show **Dashboard**, then flash Tab 2 (**Opportunity Exchange**, `localhost:4174`) showing its distinct design and `agent-manifest.json`.
- **Voiceover:** “To prove real cross-site interoperability, we built two independent open agentic websites: Opportunity OS and Opportunity Exchange — each publishing its own manifest, resolved agent network JSON, and CORS-enabled browser runtime.”

### 0:36 – 1:12 | Hero Interoperability Demo (Live Consent + Peer Execution)
- **Visual:** Switch to **AI Command Centre**. Click **“★ Find suitable AI hackathons (Peer Demo)”**.
  - Pause visibly on the **External Agent Network Consent Card** showing origin `localhost:4174`, capability `search_opportunities`, and “no profile details, no API keys.”
  - Click **Allow for Session & Query**.
  - Highlight the **Agent Activity & Trace Panel** showing `opportunity_scout` loading `http://localhost:4174`, executing `exchange_concierge`, sanitizing results, `eligibility_agent` classifying them, and `opportunity_strategist` ranking them!
- **Voiceover:** “When I ask for AI hackathons, Scout checks our local catalog first, finds no exact match, and pauses for explicit consent before contacting Opportunity Exchange. Once approved, Opportunity OS fetches the peer manifest, validates the network graph, runs the peer’s browser runtime across origins over CORS, evaluates strict eligibility, and ranks the results — separating facts from advice.”

### 1:12 – 1:32 | Trustworthy Evaluation & Prep Workspace
- **Visual:** Click **Inspect** on the top AI Hackathon to show the Eligibility Breakdown drawer (and optionally open the **Incomplete Criteria** demo listing showing `Insufficient Information`). Click **Prepare Application** to show the grounded checklist + `[PLACEHOLDER]` draft outline.
- **Voiceover:** “Our Eligibility Agent never assumes missing information — incomplete listings are honestly flagged as Insufficient Information. And Application Prep never fabricates achievements or submits automatically.”

### 1:32 – 1:50 | Network Explorer & Closing
- **Visual:** Open **Agent Network Explorer**, click **Opportunity Orchestrator** and **Opportunity Exchange**, and show the **Settings** screen highlighting visitor-controlled API keys and Data-Only Safe Mode.
- **Voiceover:** “Everything runs right in the browser with visitor-controlled LLM keys, bounded execution, and explicit user consent. Opportunity OS — never miss an opportunity that could change your future.”

import { escapeHtml } from '../runtime/schemas.js';
import {
  runDeadlineProgressAgent,
  runEligibilityAgent,
  runOpportunityStrategist,
  runStudentProfileAgent
} from '../runtime/agents.js';
import { OPPORTUNITY_CATEGORIES } from './store.js';

export function eligibilityBadgeClass(status) {
  if (status === 'Eligible') return 'badge-eligible';
  if (status === 'Possibly Eligible') return 'badge-possibly';
  if (status === 'Ineligible') return 'badge-ineligible';
  return 'badge-insufficient';
}

export function renderDemoStrip(peerCount) {
  return `
    <div class="demo-strip">
      <div>
        <strong>Demonstration Mode:</strong> Listings are clearly labeled illustrative records — always verify deadlines, prizes &amp; eligibility on official host sites.
      </div>
      <div class="small">
        ${peerCount > 0 ? `<strong>${peerCount}</strong> peer listing(s) synced` : 'Peer listings load after consent'}
      </div>
    </div>`;
}

export function computeEvaluatedCatalog(ctx) {
  const combined = [...ctx.localOpportunities, ...(ctx.state.cachedPeerOpportunities || [])];
  const seen = new Set();
  const unique = [];
  for (const opp of combined) {
    if (seen.has(opp.id)) continue;
    seen.add(opp.id);
    unique.push(opp);
  }
  const evaluated = unique.map((opportunity) => ({
    opportunity,
    eligibility: runEligibilityAgent({ opportunity, profile: ctx.state.profile })
  }));
  return runOpportunityStrategist({ evaluatedItems: evaluated, profile: ctx.state.profile }).ranked;
}

export function renderOppCard(entry, ctx, { showRecommendation = true } = {}) {
  const { opportunity: opp, eligibility, scores, daysRemaining, hiddenGem } = entry;
  const app = ctx.state.applications.find((a) => a.opportunityId === opp.id);
  const isPeer = opp.sourceOrigin && opp.sourceOrigin !== 'local';
  const deadlineText =
    daysRemaining == null
      ? opp.deadline
      : daysRemaining < 0
      ? `${opp.deadline} (passed)`
      : `${opp.deadline} (${daysRemaining}d left)`;

  return `
    <article class="opp-card">
      <div class="row-between" style="align-items:flex-start; flex-wrap:nowrap;">
        <div class="stack" style="gap:6px; min-width:0;">
          <div class="row" style="gap:6px;">
            <span class="tag">${escapeHtml(opp.category)}</span>
            <span class="badge ${eligibilityBadgeClass(eligibility.status)}">${escapeHtml(eligibility.status)}</span>
            ${isPeer ? `<span class="badge badge-peer">Peer: Exchange</span>` : `<span class="badge badge-local">Local Demo</span>`}
            ${hiddenGem ? `<span class="badge badge-gem">High-Value Gem</span>` : ''}
          </div>
          <h3 class="opp-title">${escapeHtml(opp.name)}</h3>
          <div class="opp-org">${escapeHtml(opp.organiser)} · ${escapeHtml(opp.location)}</div>
        </div>
        <div class="opp-score-ring" title="Composite relevance, eligibility, learning, impact &amp; urgency score">
          ${scores.total}
          <span>FIT</span>
        </div>
      </div>

      <p class="small" style="color:var(--ink-secondary);">${escapeHtml(opp.description)}</p>
      ${
        showRecommendation
          ? `<div class="small" style="background:var(--bg); padding:8px 10px; border-radius:8px; color:var(--ink-secondary);">
              <strong>Strategist note:</strong> ${escapeHtml(entry.subjectiveRecommendation)}
            </div>`
          : ''
      }
      <div class="opp-meta-row">
        <span>Deadline: <strong>${escapeHtml(deadlineText)}</strong></span>
        <span>Status: <strong>${escapeHtml(opp.verificationStatus)}</strong></span>
        <span style="margin-left:auto; display:flex; gap:6px;">
          <button type="button" class="btn btn-secondary btn-sm" data-action="open-detail" data-id="${escapeHtml(opp.id)}">Inspect</button>
          <button type="button" class="btn ${app ? 'btn-sage' : 'btn-primary'} btn-sm" data-action="quick-save" data-id="${escapeHtml(opp.id)}">
            ${app ? escapeHtml(app.status) : 'Save'}
          </button>
        </span>
      </div>
    </article>`;
}

/* -------------------------------------------------------------------------- */
/* 1. LANDING PAGE                                                            */
/* -------------------------------------------------------------------------- */
export function renderLanding() {
  return `
  <div style="min-height:100vh; background:var(--bg);">
    <header class="landing-nav">
      <div class="brand">
        <span class="brand-mark">OS</span>
        <div>
          <div class="brand-name">Opportunity OS</div>
          <div class="brand-sub">Open Agentic Web Platform</div>
        </div>
      </div>
      <div class="row">
        <a href="./agent-manifest.json" target="_blank" rel="noopener" class="btn btn-ghost btn-sm">Manifest</a>
        <a href="#/network" class="btn btn-ghost btn-sm">Agent Network</a>
        <button type="button" class="btn btn-secondary btn-sm" data-action="demo-enter">Load Demo Profile</button>
        <button type="button" class="btn btn-primary btn-sm" data-nav="onboarding">Get Started</button>
      </div>
    </header>

    <section class="landing-hero">
      <div>
        <div class="landing-eyebrow">Open Agentic Web · 7 Specialised Browser Agents</div>
        <h1>Never miss an opportunity that could change your future.</h1>
        <p class="landing-lead">
          Students shouldn't have to monitor dozens of disconnected portals. Describe your ambitions once — Opportunity OS coordinates an interoperable network of AI agents directly in your browser to discover, verify eligibility, rank, and prepare applications across independent provider networks.
        </p>
        <div class="row" style="gap:12px;">
          <button type="button" class="btn btn-primary" data-nav="onboarding">Build My Profile</button>
          <button type="button" class="btn btn-secondary" data-action="demo-enter">Try Interop Demo</button>
          <a class="btn btn-ghost" href="http://localhost:4174" target="_blank" rel="noopener">Open Peer Exchange ↗</a>
        </div>
        <p class="small muted" style="margin-top:16px;">
          Runs locally in your browser · Zero hardcoded API keys · Explicit consent before every external peer query.
        </p>
      </div>

      <div class="card" style="padding:22px;">
        <div class="row-between" style="margin-bottom:12px;">
          <span class="small" style="font-weight:700; color:var(--navy);">Live Multi-Agent Topology</span>
          <span class="badge badge-peer">Cross-Origin Ready</span>
        </div>
        <div class="graph-canvas" style="padding:10px;">
          <svg viewBox="0 0 420 270" width="100%" aria-label="Opportunity OS agent network preview">
            <line x1="210" y1="62" x2="78" y2="145" stroke="#b9c3d4" stroke-width="1.8" />
            <line x1="210" y1="62" x2="210" y2="145" stroke="#b9c3d4" stroke-width="1.8" />
            <line x1="210" y1="62" x2="342" y2="145" stroke="#b9c3d4" stroke-width="1.8" />
            <line x1="210" y1="62" x2="115" y2="225" stroke="#b9c3d4" stroke-width="1.5" stroke-dasharray="4 4" />
            <line x1="210" y1="62" x2="305" y2="225" stroke="#b9c3d4" stroke-width="1.5" stroke-dasharray="4 4" />
            <line x1="78" y1="145" x2="78" y2="225" stroke="#145357" stroke-width="2" stroke-dasharray="5 3" />

            <rect x="130" y="24" width="160" height="44" rx="11" fill="#14213d" />
            <text x="210" y="44" text-anchor="middle" fill="#ffffff" font-size="11" font-weight="700">Opportunity Orchestrator</text>
            <text x="210" y="58" text-anchor="middle" fill="#c7d2e6" font-size="9.5">Front Agent</text>

            <rect x="16" y="124" width="124" height="42" rx="10" fill="#ffffff" stroke="#355986" stroke-width="1.6" />
            <text x="78" y="143" text-anchor="middle" fill="#14213d" font-size="10.5" font-weight="700">Opportunity Scout</text>
            <text x="78" y="157" text-anchor="middle" fill="#687387" font-size="9">Local + Peer Discovery</text>

            <rect x="148" y="124" width="124" height="42" rx="10" fill="#ffffff" stroke="#3f6a5c" stroke-width="1.6" />
            <text x="210" y="143" text-anchor="middle" fill="#14213d" font-size="10.5" font-weight="700">Eligibility Agent</text>
            <text x="210" y="157" text-anchor="middle" fill="#687387" font-size="9">Strict Rule Evaluation</text>

            <rect x="280" y="124" width="124" height="42" rx="10" fill="#ffffff" stroke="#d3cbb9" stroke-width="1.6" />
            <text x="342" y="143" text-anchor="middle" fill="#14213d" font-size="10.5" font-weight="700">Strategist Agent</text>
            <text x="342" y="157" text-anchor="middle" fill="#687387" font-size="9">5-Factor Ranking</text>

            <rect x="12" y="205" width="132" height="42" rx="10" fill="#e8f2f2" stroke="#145357" stroke-width="1.6" />
            <text x="78" y="224" text-anchor="middle" fill="#145357" font-size="10" font-weight="700">Opportunity Exchange</text>
            <text x="78" y="238" text-anchor="middle" fill="#356669" font-size="9">External Peer (:4174)</text>

            <rect x="155" y="205" width="110" height="42" rx="10" fill="#ffffff" stroke="#d3cbb9" stroke-width="1.4" />
            <text x="210" y="224" text-anchor="middle" fill="#14213d" font-size="10" font-weight="600">Profile Agent</text>
            <text x="210" y="238" text-anchor="middle" fill="#687387" font-size="9">Skill Gaps</text>

            <rect x="275" y="205" width="130" height="42" rx="10" fill="#ffffff" stroke="#d3cbb9" stroke-width="1.4" />
            <text x="340" y="224" text-anchor="middle" fill="#14213d" font-size="10" font-weight="600">Prep &amp; Deadlines</text>
            <text x="340" y="238" text-anchor="middle" fill="#687387" font-size="9">Drafts &amp; Timelines</text>
          </svg>
        </div>
        <div class="row-between small muted" style="margin-top:12px;">
          <span>Protocol: <code>agent-manifest.json</code> + CORS</span>
          <span>Consent-gated peer calls</span>
        </div>
      </div>
    </section>

    <section class="landing-section">
      <h2>Built for real interoperability — not a wrapper</h2>
      <p class="muted" style="max-width:680px; margin-bottom:24px;">
        Opportunity OS separates private student data from public agent graphs and actually loads an independent peer provider site over CORS when you grant consent.
      </p>
      <div class="grid-3">
        <div class="card">
          <h3 style="font-size:16px; margin-bottom:6px;">Fragmented → Coordinated</h3>
          <p class="small muted">One Orchestrator delegates to Opportunity Scout, Profile, Eligibility, Strategist, Application Prep, and Deadline agents with visible traces.</p>
        </div>
        <div class="card">
          <h3 style="font-size:16px; margin-bottom:6px;">Trustworthy Eligibility</h3>
          <p class="small muted">Every listing is checked strictly as Eligible, Possibly Eligible, Ineligible, or Insufficient Information. Missing requirements are never guessed.</p>
        </div>
        <div class="card">
          <h3 style="font-size:16px; margin-bottom:6px;">True Cross-Site Delegation</h3>
          <p class="small muted">Ask for “AI hackathons” in the Command Centre to watch Scout request consent, query Opportunity Exchange on another origin, and merge ranked results.</p>
        </div>
      </div>
    </section>

    <section class="landing-section" style="padding-bottom:64px;">
      <div class="card row-between" style="background:var(--navy); color:#fff; border-color:var(--navy); padding:28px 32px;">
        <div>
          <h2 style="color:#fff; font-size:26px;">Ready to test the cross-site agent workflow?</h2>
          <p style="color:#cbd5e7; margin-top:6px;">Load the demo student profile to jump directly into the Dashboard and Command Centre.</p>
        </div>
        <div class="row">
          <button type="button" class="btn btn-secondary" data-action="demo-enter">Enter Opportunity OS →</button>
        </div>
      </div>
    </section>
  </div>`;
}

/* -------------------------------------------------------------------------- */
/* 2. ONBOARDING WIZARD                                                       */
/* -------------------------------------------------------------------------- */
export function renderOnboarding(ctx) {
  const step = ctx.onboardingStep || 1;
  const p = ctx.onboardingDraft || ctx.state.profile;
  const allSkills = ['JavaScript', 'Python', 'AI/ML', 'TypeScript', 'HTML/CSS', 'APIs', 'Data Science', 'Research', 'Writing', 'Git', 'Product Design', 'Embedded Systems', 'HCI', 'Policy'];
  const allInterests = ['AI', 'Multi-Agent Systems', 'Open Source', 'Web Standards', 'Climate', 'Healthcare', 'Robotics', 'Startups', 'HCI', 'Policy', 'Social Impact'];
  const modes = ['Remote', 'Hybrid', 'In-Person'];

  return `
  <div class="page-wrap" style="max-width:760px;">
    <div class="page-head">
      <div>
        <h1>Personalise Opportunity OS</h1>
        <p class="sub">Your profile stays strictly inside your browser and is never shared with external peer networks.</p>
      </div>
      <button type="button" class="btn btn-ghost btn-sm" data-action="demo-enter">Skip &amp; Load Demo Profile</button>
    </div>

    <div class="stepper">
      <div class="step-pill ${step === 1 ? 'active' : step > 1 ? 'done' : ''}">1. Academics</div>
      <div class="step-pill ${step === 2 ? 'active' : step > 2 ? 'done' : ''}">2. Skills &amp; Interests</div>
      <div class="step-pill ${step === 3 ? 'active' : ''}">3. Goals &amp; Types</div>
    </div>

    <form id="onboarding-form" class="card stack">
      ${
        step === 1
          ? `
        <div class="grid-2">
          <div class="field">
            <label for="ob-name">Full Name</label>
            <input id="ob-name" type="text" required value="${escapeHtml(p.name)}" placeholder="e.g. Ananya Rao" />
          </div>
          <div class="field">
            <label for="ob-level">Education Level</label>
            <select id="ob-level">
              ${['Undergraduate', 'Postgraduate', 'PhD', 'Recent Graduate', 'High School']
                .map((lvl) => `<option ${p.educationLevel === lvl ? 'selected' : ''}>${lvl}</option>`)
                .join('')}
            </select>
          </div>
          <div class="field">
            <label for="ob-inst">Institution</label>
            <input id="ob-inst" type="text" value="${escapeHtml(p.institution)}" placeholder="University or college" />
          </div>
          <div class="field">
            <label for="ob-grad">Graduation Year</label>
            <input id="ob-grad" type="number" min="2020" max="2035" value="${escapeHtml(p.graduationYear || '')}" />
          </div>
          <div class="field">
            <label for="ob-loc">Location</label>
            <input id="ob-loc" type="text" value="${escapeHtml(p.location)}" placeholder="City, Country" />
          </div>
          <div class="field">
            <label for="ob-age">Age (optional — used only for stated age rules)</label>
            <input id="ob-age" type="number" min="13" max="99" value="${escapeHtml(p.age ?? '')}" placeholder="Leave blank if you prefer not to set" />
          </div>
        </div>`
          : step === 2
          ? `
        <div class="field">
          <label>Skills</label>
          <div class="check-grid" data-pill-group="skills">
            ${allSkills
              .map((s) => `<button type="button" class="check-pill ${(p.skills || []).includes(s) ? 'selected' : ''}" data-action="toggle-ob-pill" data-group="skills" data-val="${escapeHtml(s)}">${escapeHtml(s)}</button>`)
              .join('')}
          </div>
        </div>
        <div class="field">
          <label>Interests</label>
          <div class="check-grid" data-pill-group="interests">
            ${allInterests
              .map((s) => `<button type="button" class="check-pill ${(p.interests || []).includes(s) ? 'selected' : ''}" data-action="toggle-ob-pill" data-group="interests" data-val="${escapeHtml(s)}">${escapeHtml(s)}</button>`)
              .join('')}
          </div>
        </div>`
          : `
        <div class="field">
          <label for="ob-goals">Career Goals</label>
          <textarea id="ob-goals" placeholder="Describe what you want to build, learn, or achieve...">${escapeHtml(p.careerGoals)}</textarea>
        </div>
        <div class="field">
          <label>Opportunity Categories</label>
          <div class="check-grid">
            ${OPPORTUNITY_CATEGORIES.map(
              (c) => `<button type="button" class="check-pill ${(p.opportunityCategories || []).includes(c) ? 'selected' : ''}" data-action="toggle-ob-pill" data-group="opportunityCategories" data-val="${escapeHtml(c)}">${escapeHtml(c)}</button>`
            ).join('')}
          </div>
        </div>
        <div class="field">
          <label>Preferred Participation Modes</label>
          <div class="check-grid">
            ${modes
              .map((m) => `<button type="button" class="check-pill ${(p.preferredTypes || []).includes(m) ? 'selected' : ''}" data-action="toggle-ob-pill" data-group="preferredTypes" data-val="${escapeHtml(m)}">${escapeHtml(m)}</button>`)
              .join('')}
          </div>
        </div>`
      }
      <div class="divider"></div>
      <div class="row-between">
        <button type="button" class="btn btn-secondary" ${step === 1 ? 'disabled' : ''} data-action="ob-back">← Back</button>
        <button type="button" class="btn btn-primary" data-action="${step === 3 ? 'ob-finish' : 'ob-next'}">
          ${step === 3 ? 'Save &amp; Launch Dashboard →' : 'Continue →'}
        </button>
      </div>
    </form>
  </div>`;
}

/* -------------------------------------------------------------------------- */
/* 3. PERSONAL DASHBOARD                                                      */
/* -------------------------------------------------------------------------- */
export function renderDashboard(ctx) {
  const ranked = computeEvaluatedCatalog(ctx);
  const allOpps = ranked.map((r) => r.opportunity);
  const profInsights = runStudentProfileAgent({ profile: ctx.state.profile, opportunities: allOpps });
  const deadlines = runDeadlineProgressAgent({ applications: ctx.state.applications, opportunities: allOpps });

  const eligibleCount = ranked.filter((r) => r.eligibility.status === 'Eligible').length;
  const possiblyCount = ranked.filter((r) => r.eligibility.status === 'Possibly Eligible').length;
  const insufficientCount = ranked.filter((r) => r.eligibility.status === 'Insufficient Information').length;
  const ineligibleCount = ranked.filter((r) => r.eligibility.status === 'Ineligible').length;
  const total = Math.max(1, ranked.length);
  const activeApps = ctx.state.applications.filter((a) => ['Interested', 'Preparing', 'Applied', 'Shortlisted'].includes(a.status));

  const firstName = (ctx.state.profile.name || 'Student').split(' ')[0];

  return `
  <div class="page-wrap">
    ${renderDemoStrip((ctx.state.cachedPeerOpportunities || []).length)}
    <div class="page-head">
      <div>
        <h1>Welcome back, ${escapeHtml(firstName)}</h1>
        <p class="sub">${escapeHtml(ctx.state.profile.educationLevel || '')}${ctx.state.profile.institution ? ` · ${escapeHtml(ctx.state.profile.institution)}` : ''} · Profile ${profInsights.completeness}% complete</p>
      </div>
      <div class="row">
        <button type="button" class="btn btn-secondary" data-nav="command">Ask Orchestrator</button>
        <button type="button" class="btn btn-primary" data-nav="explorer">Explore Opportunities</button>
      </div>
    </div>

    <div class="grid-4" style="margin-bottom:20px;">
      <div class="stat-card">
        <div class="stat-label">Eligible Matches</div>
        <div class="stat-value">${eligibleCount}</div>
        <div class="stat-note">of ${ranked.length} discovered listings</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Upcoming Urgent Deadlines</div>
        <div class="stat-value">${deadlines.urgent.length}</div>
        <div class="stat-note">saved &amp; due within 14 days</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Active Applications</div>
        <div class="stat-value">${activeApps.length}</div>
        <div class="stat-note">${ctx.state.applications.length} total saved</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Connected Peer Networks</div>
        <div class="stat-value">${ctx.state.peers.filter((p) => p.enabled).length}</div>
        <div class="stat-note">${(ctx.state.cachedPeerOpportunities || []).length} peer item(s) synced</div>
      </div>
    </div>

    <div class="grid-2" style="margin-bottom:20px;">
      <div class="card stack">
        <div class="row-between">
          <h3>Eligibility Overview</h3>
          <span class="small muted">Strict rule evaluation</span>
        </div>
        <div class="bar-track" aria-label="Eligibility distribution">
          <div class="bar-seg-eligible" style="width:${(eligibleCount / total) * 100}%"></div>
          <div class="bar-seg-possibly" style="width:${(possiblyCount / total) * 100}%"></div>
          <div class="bar-seg-insufficient" style="width:${(insufficientCount / total) * 100}%"></div>
          <div class="bar-seg-ineligible" style="width:${(ineligibleCount / total) * 100}%"></div>
        </div>
        <div class="row small" style="gap:14px;">
          <span><strong style="color:var(--sage);">${eligibleCount}</strong> Eligible</span>
          <span><strong style="color:var(--blue);">${possiblyCount}</strong> Possibly</span>
          <span><strong>${insufficientCount}</strong> Insufficient Info</span>
          <span><strong style="color:var(--rose);">${ineligibleCount}</strong> Ineligible</span>
        </div>
        <div class="divider"></div>
        <div class="row-between">
          <span class="small muted">Need AI hackathons from Opportunity Exchange?</span>
          <button type="button" class="btn btn-secondary btn-sm" data-action="run-preset-query" data-query="Find suitable AI hackathons">Run Interop Demo →</button>
        </div>
      </div>

      <div class="card stack">
        <div class="row-between">
          <h3>Skill Development Suggestions</h3>
          <button type="button" class="btn btn-ghost btn-sm" data-nav="profile">Edit Profile</button>
        </div>
        ${
          profInsights.skillGaps.length === 0
            ? `<p class="small muted">Your skills align well with all currently loaded opportunities.</p>`
            : `<div class="row" style="gap:8px;">
                ${profInsights.skillGaps
                  .map(
                    (g) => `<span class="tag" style="padding:5px 10px;">
                      <strong>${escapeHtml(g.skill)}</strong> · ${g.isRequired ? 'required' : 'preferred'} in ${g.count}
                    </span>`
                  )
                  .join('')}
              </div>`
        }
        <div class="divider"></div>
        <div>
          <div class="small" style="font-weight:600; margin-bottom:6px;">Active-Session Deadline Reminders</div>
          ${
            deadlines.reminders.length === 0
              ? `<p class="small muted">No urgent saved deadlines right now. Save opportunities to activate reminders.</p>`
              : deadlines.reminders
                  .slice(0, 3)
                  .map((r) => `<div class="small" style="color:var(--amber); margin-bottom:4px;">• ${escapeHtml(r.message)}</div>`)
                  .join('')
          }
        </div>
      </div>
    </div>

    <div class="row-between" style="margin-bottom:14px;">
      <h2>Top Recommended Opportunities</h2>
      <button type="button" class="btn btn-ghost btn-sm" data-nav="explorer">View all ${ranked.length} →</button>
    </div>
    <div class="grid-2">
      ${ranked.slice(0, 4).map((entry) => renderOppCard(entry, ctx)).join('')}
    </div>
  </div>`;
}

/* -------------------------------------------------------------------------- */
/* 4. OPPORTUNITY EXPLORER                                                    */
/* -------------------------------------------------------------------------- */
export function renderExplorer(ctx) {
  const f = ctx.explorerFilters;
  const allRanked = computeEvaluatedCatalog(ctx);

  const filtered = allRanked.filter((entry) => {
    const opp = entry.opportunity;
    if (f.category && opp.category !== f.category) return false;
    if (f.eligibility && entry.eligibility.status !== f.eligibility) return false;
    if (f.source === 'local' && opp.sourceOrigin !== 'local') return false;
    if (f.source === 'peer' && opp.sourceOrigin === 'local') return false;
    if (f.deadline === '14' && (entry.daysRemaining == null || entry.daysRemaining < 0 || entry.daysRemaining > 14)) return false;
    if (f.deadline === '30' && (entry.daysRemaining == null || entry.daysRemaining < 0 || entry.daysRemaining > 30)) return false;
    if (f.search) {
      const q = f.search.toLowerCase();
      const hay = `${opp.name} ${opp.organiser} ${opp.description} ${(opp.tags || []).join(' ')} ${opp.category}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if (f.sort === 'deadline') {
    filtered.sort((a, b) => (a.daysRemaining ?? 9999) - (b.daysRemaining ?? 9999));
  }

  return `
  <div class="page-wrap">
    ${renderDemoStrip((ctx.state.cachedPeerOpportunities || []).length)}
    <div class="page-head">
      <div>
        <h1>Opportunity Explorer</h1>
        <p class="sub">Search, filter, and inspect every discovered local and peer-network opportunity with transparent fit scores.</p>
      </div>
      <div class="row">
        <button type="button" class="btn btn-secondary" data-action="run-preset-query" data-query="Find suitable AI hackathons">Sync Peer AI Hackathons</button>
      </div>
    </div>

    <div class="card card-tight" style="margin-bottom:20px;">
      <div class="grid-4" style="gap:10px;">
        <input type="search" id="exp-search" placeholder="Search title, skill, tag..." value="${escapeHtml(f.search)}" />
        <select id="exp-category">
          <option value="">All Categories</option>
          ${OPPORTUNITY_CATEGORIES.map((c) => `<option value="${escapeHtml(c)}" ${f.category === c ? 'selected' : ''}>${escapeHtml(c)}</option>`).join('')}
        </select>
        <select id="exp-eligibility">
          <option value="">All Eligibility</option>
          ${['Eligible', 'Possibly Eligible', 'Insufficient Information', 'Ineligible']
            .map((e) => `<option value="${escapeHtml(e)}" ${f.eligibility === e ? 'selected' : ''}>${escapeHtml(e)}</option>`)
            .join('')}
        </select>
        <div class="row" style="gap:8px; flex-wrap:nowrap;">
          <select id="exp-deadline">
            <option value="">Any Deadline</option>
            <option value="14" ${f.deadline === '14' ? 'selected' : ''}>Next 14 days</option>
            <option value="30" ${f.deadline === '30' ? 'selected' : ''}>Next 30 days</option>
          </select>
          <select id="exp-source">
            <option value="">All Sources</option>
            <option value="local" ${f.source === 'local' ? 'selected' : ''}>Local</option>
            <option value="peer" ${f.source === 'peer' ? 'selected' : ''}>Peer</option>
          </select>
        </div>
      </div>
      <div class="row-between small muted" style="margin-top:10px;">
        <span>Showing <strong>${filtered.length}</strong> of ${allRanked.length} opportunity(ies)</span>
        <div class="row">
          <label for="exp-sort">Sort:</label>
          <select id="exp-sort" style="width:auto; padding:4px 8px; font-size:12px;">
            <option value="fit" ${f.sort === 'fit' ? 'selected' : ''}>Highest Fit Score</option>
            <option value="deadline" ${f.sort === 'deadline' ? 'selected' : ''}>Soonest Deadline</option>
          </select>
          <button type="button" class="btn btn-ghost btn-sm" data-action="clear-explorer-filters">Reset</button>
        </div>
      </div>
    </div>

    ${
      filtered.length === 0
        ? `<div class="card" style="text-align:center; padding:38px;">
            <h3 style="margin-bottom:8px;">No matching opportunities in current filters</h3>
            <p class="small muted" style="margin-bottom:16px;">If you are looking for AI hackathons, query the connected Opportunity Exchange peer agent network.</p>
            <button type="button" class="btn btn-primary" data-action="run-preset-query" data-query="Find suitable AI hackathons">Ask Scout to Search Peer Networks</button>
          </div>`
        : `<div class="grid-2">${filtered.map((entry) => renderOppCard(entry, ctx)).join('')}</div>`
    }
  </div>`;
}

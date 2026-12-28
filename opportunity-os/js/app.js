import {
  createDemoProfile,
  loadState,
  loadVisitorApiKey,
  resetAllData,
  saveState,
  saveVisitorApiKey
} from './store.js';
import {
  computeEvaluatedCatalog,
  eligibilityBadgeClass,
  renderDashboard,
  renderExplorer,
  renderLanding,
  renderOnboarding
} from './views-core.js';
import { renderAgentNetwork, renderCommandCentre } from './views-agents.js';
import { renderApplications, renderProfile, renderSettings } from './views-workspace.js';
import { runOpportunityOrchestrator } from '../runtime/agent-runtime.js';
import { runApplicationPrepAgent } from '../runtime/agents.js';
import { inspectPeerManifest } from '../runtime/peer-client.js';
import { escapeHtml, sanitizeOpportunity } from '../runtime/schemas.js';

const PRESET_ENDPOINTS = {
  openai: { baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
  openrouter: { baseUrl: 'https://openrouter.ai/api/v1', model: 'openai/gpt-4o-mini' },
  groq: { baseUrl: 'https://api.groq.com/openai/v1', model: 'llama-3.3-70b-versatile' },
  ollama: { baseUrl: 'http://localhost:11434/v1', model: 'llama3.2' },
  custom: { baseUrl: '', model: '' }
};

const ctx = {
  route: 'landing',
  state: loadState(),
  apiKey: '',
  localOpportunities: [],
  localManifest: null,
  localNetworkDef: null,
  onboardingStep: 1,
  onboardingDraft: null,
  explorerFilters: { search: '', category: '', eligibility: '', deadline: '', source: '', sort: 'fit' },
  appStatusTab: 'All',
  selectedNodeId: 'opportunity_orchestrator',
  inspectedPeerJson: '',
  isRunningAgent: false,
  sidebarOpen: false
};
ctx.apiKey = loadVisitorApiKey(ctx.state.settings.llm.persistKeyLocally);

function showToast(msg, kind = 'info') {
  const root = document.getElementById('toast-root');
  if (!root) return;
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.textContent = msg;
  root.appendChild(el);
  setTimeout(() => el.remove(), 3600);
}

function parseRoute() {
  const hash = (window.location.hash || '').replace(/^#\/?/, '').split('?')[0];
  const valid = ['landing', 'onboarding', 'dashboard', 'explorer', 'command', 'applications', 'profile', 'network', 'settings'];
  if (valid.includes(hash)) return hash;
  return ctx.state.onboarded ? 'dashboard' : 'landing';
}

function navigate(route) {
  ctx.route = route;
  ctx.sidebarOpen = false;
  if (route === 'onboarding' && !ctx.onboardingDraft) {
    ctx.onboardingDraft = JSON.parse(JSON.stringify(ctx.state.profile));
    ctx.onboardingStep = 1;
  }
  window.location.hash = `#/${route}`;
  render();
}

function renderSidebar() {
  const items = [
    { id: 'dashboard', label: 'Dashboard', icon: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3' },
    { id: 'explorer', label: 'Opportunity Explorer', icon: 'M21 21l-4.35-4.35M10 18a8 8 0 100-16 8 8 0 000 16z' },
    { id: 'command', label: 'AI Command Centre', icon: 'M8 10h.01M12 10h.01M16 10h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z' },
    { id: 'applications', label: 'My Applications', icon: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2', badge: ctx.state.applications.length }
  ];
  const systemItems = [
    { id: 'profile', label: 'Student Profile', icon: 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z' },
    { id: 'network', label: 'Agent Network', icon: 'M12 6v6m0 0v6m0-6h6m-6 0H6', badge: '7+1' },
    { id: 'settings', label: 'Settings & Privacy', icon: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z' }
  ];
  const llmActive = ctx.state.settings.llm.mode === 'openai-compatible' && Boolean(ctx.apiKey);

  return `
  <aside class="sidebar ${ctx.sidebarOpen ? 'open' : ''}" aria-label="Primary navigation">
    <a href="#/landing" class="brand" data-nav="landing">
      <span class="brand-mark">OS</span>
      <div>
        <div class="brand-name">Opportunity OS</div>
        <div class="brand-sub">Open Agentic Web</div>
      </div>
    </a>

    <div class="nav-group">
      <div class="nav-label">Workspace</div>
      ${items
        .map(
          (i) => `<button type="button" class="nav-item ${ctx.route === i.id ? 'active' : ''}" data-nav="${i.id}">
            <svg class="nav-icon" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="${i.icon}"/></svg>
            <span>${i.label}</span>
            ${i.badge ? `<span class="nav-badge">${i.badge}</span>` : ''}
          </button>`
        )
        .join('')}
    </div>

    <div class="nav-group">
      <div class="nav-label">Intelligence</div>
      ${systemItems
        .map(
          (i) => `<button type="button" class="nav-item ${ctx.route === i.id ? 'active' : ''}" data-nav="${i.id}">
            <svg class="nav-icon" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="${i.icon}"/></svg>
            <span>${i.label}</span>
            ${i.badge ? `<span class="nav-badge">${i.badge}</span>` : ''}
          </button>`
        )
        .join('')}
    </div>

    <div class="sidebar-footer">
      <div><span class="mode-dot ${llmActive ? 'llm' : ''}"></span><strong>${llmActive ? 'Visitor LLM Active' : 'Local Rule Engine'}</strong></div>
      <div class="muted">7 internal agents · ${ctx.state.peers.filter((p) => p.enabled).length} peer configured</div>
      <a href="http://localhost:4174" target="_blank" rel="noopener" style="font-size:11.5px; text-decoration:none; font-weight:600;">Opportunity Exchange (:4174) ↗</a>
    </div>
  </aside>`;
}

function render() {
  const root = document.getElementById('app');
  if (ctx.route === 'landing') {
    root.innerHTML = renderLanding();
    return;
  }

  let bodyHtml = '';
  if (ctx.route === 'onboarding') bodyHtml = renderOnboarding(ctx);
  else if (ctx.route === 'dashboard') bodyHtml = renderDashboard(ctx);
  else if (ctx.route === 'explorer') bodyHtml = renderExplorer(ctx);
  else if (ctx.route === 'command') bodyHtml = renderCommandCentre(ctx);
  else if (ctx.route === 'applications') bodyHtml = renderApplications(ctx);
  else if (ctx.route === 'profile') bodyHtml = renderProfile(ctx);
  else if (ctx.route === 'network') bodyHtml = renderAgentNetwork(ctx);
  else if (ctx.route === 'settings') bodyHtml = renderSettings(ctx);

  root.innerHTML = `
  <div class="shell">
    ${renderSidebar()}
    <div class="main-area">
      <div class="topbar">
        <button type="button" class="btn btn-secondary btn-sm" data-action="toggle-sidebar">☰ Menu</button>
        <strong>Opportunity OS</strong>
        <button type="button" class="btn btn-primary btn-sm" data-nav="command">Ask AI</button>
      </div>
      ${bodyHtml}
    </div>
  </div>`;

  // Auto-scroll command centre chat to latest message
  const ccMsg = document.getElementById('cc-messages');
  if (ccMsg) ccMsg.scrollTop = ccMsg.scrollHeight;
}

function closeModal() {
  document.getElementById('modal-root').innerHTML = '';
}

function findOpportunityEntry(id) {
  const ranked = computeEvaluatedCatalog(ctx);
  return ranked.find((r) => r.opportunity.id === id) || null;
}

function openOpportunityDetail(id) {
  const entry = findOpportunityEntry(id);
  if (!entry) return;
  const { opportunity: opp, eligibility, scores, objectiveFacts, subjectiveRecommendation } = entry;
  const app = ctx.state.applications.find((a) => a.opportunityId === opp.id);

  document.getElementById('modal-root').innerHTML = `
  <div class="modal-backdrop" data-action="close-modal-bg">
    <div class="drawer" role="dialog" aria-modal="true" aria-label="${escapeHtml(opp.name)}">
      <div class="row-between">
        <div class="row" style="gap:6px;">
          <span class="tag">${escapeHtml(opp.category)}</span>
          <span class="badge ${eligibilityBadgeClass(eligibility.status)}">${escapeHtml(eligibility.status)}</span>
          <span class="badge badge-demo">${escapeHtml(opp.verificationStatus)}</span>
        </div>
        <button type="button" class="btn btn-ghost btn-sm" data-action="close-modal">✕ Close</button>
      </div>

      <div>
        <h2 class="serif" style="font-size:26px; line-height:1.2;">${escapeHtml(opp.name)}</h2>
        <p class="small muted" style="margin-top:4px;">${escapeHtml(opp.organiser)} · ${escapeHtml(opp.location)} (${escapeHtml(opp.mode)})</p>
      </div>

      <p style="font-size:14px; color:var(--ink-secondary);">${escapeHtml(opp.description)}</p>

      <div class="card card-tight" style="background:var(--bg); box-shadow:none;">
        <div class="row-between" style="margin-bottom:8px;">
          <strong class="small">Multi-Factor Strategist Score</strong>
          <strong style="font-size:18px; color:var(--navy);">${scores.total}/100</strong>
        </div>
        <div class="grid-3 small" style="gap:8px;">
          <div>Relevance: <strong>${scores.relevance}</strong></div>
          <div>Eligibility: <strong>${scores.eligibility}</strong></div>
          <div>Learning: <strong>${scores.learningValue}</strong></div>
          <div>Career Impact: <strong>${scores.careerImpact}</strong></div>
          <div>Urgency: <strong>${scores.urgency}</strong></div>
          <div>Est. Effort: <strong>${opp.estimatedEffortHours}h</strong></div>
        </div>
      </div>

      <div class="stack" style="gap:8px;">
        <h3 style="font-size:15px;">Eligibility Breakdown (Strict Rule Check)</h3>
        <p class="small muted">${escapeHtml(eligibility.explanation)}</p>
        ${eligibility.checks
          .map(
            (c) => `
          <div class="crit-row">
            <span class="crit-dot ${escapeHtml(c.status)}"></span>
            <div><strong>${escapeHtml(c.criterion)}:</strong> ${escapeHtml(c.detail)}</div>
          </div>`
          )
          .join('')}
      </div>

      <div class="grid-2" style="gap:12px;">
        <div class="card card-tight" style="box-shadow:none;">
          <div class="small" style="font-weight:700; margin-bottom:5px;">Objective Facts</div>
          ${objectiveFacts.map((f) => `<div class="small muted" style="margin-bottom:3px;">• ${escapeHtml(f)}</div>`).join('')}
          <div class="small muted" style="margin-top:4px;">• Last verified: ${escapeHtml(opp.lastVerified)}</div>
          <div class="small muted">• Benefits: ${escapeHtml(opp.benefits)}</div>
        </div>
        <div class="card card-tight" style="background:var(--sage-soft); border-color:#cfe0d8; box-shadow:none;">
          <div class="small" style="font-weight:700; color:var(--sage); margin-bottom:5px;">Subjective Recommendation</div>
          <p class="small" style="color:var(--ink);">${escapeHtml(subjectiveRecommendation)}</p>
        </div>
      </div>

      <div>
        <div class="small" style="font-weight:700; margin-bottom:6px;">Stated Required Documents</div>
        <div class="row" style="gap:6px;">
          ${(opp.requiredDocuments || []).map((d) => `<span class="tag">${escapeHtml(d)}</span>`).join('')}
        </div>
      </div>

      <div class="small muted" style="border-top:1px solid var(--border); padding-top:12px;">
        <strong>Source:</strong> ${escapeHtml(opp.originalSource)} (<code>${escapeHtml(opp.sourceOrigin)}</code>)<br/>
        <strong>Application link:</strong> ${
          opp.applicationUrl.startsWith('http')
            ? `<a href="${escapeHtml(opp.applicationUrl)}" target="_blank" rel="noopener">${escapeHtml(opp.applicationUrl)}</a>`
            : `<span>Demonstration listing — verify on official organiser website before applying.</span>`
        }
      </div>

      <div class="row" style="margin-top:auto;">
        <button type="button" class="btn btn-primary" data-action="quick-save" data-id="${escapeHtml(opp.id)}">${app ? `Saved (${escapeHtml(app.status)})` : 'Save Opportunity'}</button>
        <button type="button" class="btn btn-secondary" data-action="open-prep" data-id="${escapeHtml(opp.id)}">Prepare Application</button>
      </div>
    </div>
  </div>`;
}

function saveOpportunity(id, initialStatus = 'Interested') {
  const existing = ctx.state.applications.find((a) => a.opportunityId === id);
  if (existing) {
    showToast(`Already tracked as "${existing.status}".`, 'info');
    return existing;
  }
  const entry = findOpportunityEntry(id);
  if (!entry) return null;
  const prep = runApplicationPrepAgent({ opportunity: entry.opportunity, profile: ctx.state.profile });
  const record = {
    opportunityId: id,
    status: initialStatus,
    savedAt: new Date().toISOString(),
    snapshot: entry.opportunity,
    prep
  };
  ctx.state.applications.push(record);
  saveState(ctx.state);
  showToast(`Saved "${entry.opportunity.name}" to My Applications.`, 'success');
  return record;
}

function openPrepWorkspace(id) {
  let app = ctx.state.applications.find((a) => a.opportunityId === id);
  if (!app) app = saveOpportunity(id, 'Preparing');
  if (!app) return;
  const entry = findOpportunityEntry(id);
  const opp = entry?.opportunity || app.snapshot;
  if (!app.prep) {
    app.prep = runApplicationPrepAgent({ opportunity: opp, profile: ctx.state.profile });
    saveState(ctx.state);
  }

  document.getElementById('modal-root').innerHTML = `
  <div class="modal-backdrop" data-action="close-modal-bg">
    <div class="drawer" role="dialog" aria-modal="true" aria-label="Application Preparation Workspace">
      <div class="row-between">
        <span class="badge badge-navy">Application Preparation Agent</span>
        <button type="button" class="btn btn-ghost btn-sm" data-action="close-modal">✕ Close</button>
      </div>
      <div>
        <h2 class="serif" style="font-size:24px;">${escapeHtml(opp.name)}</h2>
        <p class="small muted">Deadline: ${escapeHtml(opp.deadline)} · Status: <strong>${escapeHtml(app.status)}</strong></p>
      </div>

      <div class="demo-strip" style="margin-bottom:0;">
        <div><strong>Human-in-the-Loop Guarantee:</strong> Drafts never fabricate achievements and Opportunity OS never submits applications automatically.</div>
      </div>

      <div class="stack" style="gap:8px;">
        <h3 style="font-size:15px;">Tailored Checklist</h3>
        ${app.prep.checklist
          .map(
            (item) => `
          <label class="crit-row" style="cursor:pointer;">
            <input type="checkbox" ${item.done ? 'checked' : ''} data-action="toggle-checklist" data-id="${escapeHtml(id)}" data-item="${escapeHtml(item.id)}" style="width:auto; margin-top:3px;" />
            <span style="${item.done ? 'text-decoration:line-through; color:var(--ink-muted);' : ''}">${escapeHtml(item.label)}</span>
          </label>`
          )
          .join('')}
      </div>

      <div class="field">
        <label for="prep-draft-area">Statement of Interest / Application Draft (Editable)</label>
        <textarea id="prep-draft-area" style="min-height:240px; font-family:var(--mono); font-size:12px;">${escapeHtml(app.prep.draftOutline)}</textarea>
      </div>

      <div class="row-between">
        <button type="button" class="btn btn-secondary btn-sm" data-action="save-prep-draft" data-id="${escapeHtml(id)}">Save Draft</button>
        <button type="button" class="btn btn-sage btn-sm" data-action="confirm-mark-applied" data-id="${escapeHtml(id)}">Confirm I Submitted Manually → Applied</button>
      </div>
    </div>
  </div>`;
}

async function runCommandQuery(query) {
  const clean = String(query || '').trim();
  if (!clean || ctx.isRunningAgent) return;

  ctx.isRunningAgent = true;
  ctx.state.chatHistory.push({ role: 'user', text: clean, timestamp: new Date().toISOString() });
  if (ctx.route !== 'command') navigate('command');
  else render();

  const consumeOnce = [];
  try {
    const result = await runOpportunityOrchestrator({
      message: clean,
      profile: ctx.state.profile,
      localOpportunities: ctx.localOpportunities,
      cachedPeerOpportunities: ctx.state.cachedPeerOpportunities,
      applications: ctx.state.applications,
      peers: ctx.state.peers,
      peerConsents: ctx.state.peerConsents,
      settings: {
        ...ctx.state.settings,
        llm: { ...ctx.state.settings.llm, apiKey: ctx.apiKey }
      },
      consumeOnceConsentOrigins: consumeOnce
    });

    // Consume any allow_once permissions right after use
    for (const origin of consumeOnce) {
      if (ctx.state.peerConsents[origin] === 'allow_once') {
        ctx.state.peerConsents[origin] = 'ask';
      }
    }

    // Merge sanitized peer opportunities into local cache for Explorer & Dashboard
    if (Array.isArray(result.recommendations)) {
      const existingMap = new Map((ctx.state.cachedPeerOpportunities || []).map((o) => [o.id, o]));
      for (const r of result.recommendations) {
        if (r.opportunity.sourceOrigin && r.opportunity.sourceOrigin !== 'local') {
          existingMap.set(r.opportunity.id, r.opportunity);
        }
      }
      ctx.state.cachedPeerOpportunities = [...existingMap.values()];
    }

    ctx.state.lastTrace = result.trace || [];
    ctx.state.lastPeerMeta = result.peerResultsMeta || [];
    ctx.state.chatHistory.push({
      role: 'agent',
      replayQuery: clean,
      result,
      timestamp: new Date().toISOString()
    });
    saveState(ctx.state);
  } catch (err) {
    ctx.state.chatHistory.push({
      role: 'agent',
      result: {
        summary: `Execution error: ${err.message}`,
        agentsInvolved: ['opportunity_orchestrator'],
        recommendations: [],
        consentRequests: [],
        peerResultsMeta: [],
        trace: [{ agent: 'opportunity_orchestrator', action: 'error', detail: err.message, elapsedMs: 0 }]
      }
    });
    showToast(err.message, 'warn');
  } finally {
    ctx.isRunningAgent = false;
    render();
  }
}

function captureOnboardingStepInputs() {
  const d = ctx.onboardingDraft || (ctx.onboardingDraft = JSON.parse(JSON.stringify(ctx.state.profile)));
  if (ctx.onboardingStep === 1) {
    const nameEl = document.getElementById('ob-name');
    if (nameEl) d.name = nameEl.value.trim();
    const lvlEl = document.getElementById('ob-level');
    if (lvlEl) d.educationLevel = lvlEl.value;
    const instEl = document.getElementById('ob-inst');
    if (instEl) d.institution = instEl.value.trim();
    const gradEl = document.getElementById('ob-grad');
    if (gradEl) d.graduationYear = Number(gradEl.value) || null;
    const locEl = document.getElementById('ob-loc');
    if (locEl) d.location = locEl.value.trim();
    const ageEl = document.getElementById('ob-age');
    if (ageEl) d.age = ageEl.value !== '' ? Number(ageEl.value) : '';
  } else if (ctx.onboardingStep === 3) {
    const gEl = document.getElementById('ob-goals');
    if (gEl) d.careerGoals = gEl.value.trim();
  }
}

function bindEvents() {
  document.addEventListener('click', async (e) => {
    const navEl = e.target.closest('[data-nav]');
    if (navEl) {
      e.preventDefault();
      navigate(navEl.dataset.nav);
      return;
    }

    const actEl = e.target.closest('[data-action]');
    if (!actEl) return;
    const action = actEl.dataset.action;

    if (action === 'close-modal') {
      closeModal();
      return;
    }
    if (action === 'close-modal-bg' && e.target === actEl) {
      closeModal();
      return;
    }
    if (action === 'toggle-sidebar') {
      ctx.sidebarOpen = !ctx.sidebarOpen;
      render();
      return;
    }
    if (action === 'demo-enter') {
      ctx.state.profile = createDemoProfile();
      ctx.state.onboarded = true;
      saveState(ctx.state);
      showToast('Demo student profile loaded.', 'success');
      navigate('dashboard');
      return;
    }
    if (action === 'open-detail') {
      openOpportunityDetail(actEl.dataset.id);
      return;
    }
    if (action === 'open-prep') {
      openPrepWorkspace(actEl.dataset.id);
      return;
    }
    if (action === 'quick-save') {
      saveOpportunity(actEl.dataset.id);
      render();
      return;
    }
    if (action === 'run-preset-query') {
      await runCommandQuery(actEl.dataset.query);
      return;
    }
    if (action === 'clear-chat') {
      ctx.state.chatHistory = [];
      ctx.state.lastTrace = [];
      saveState(ctx.state);
      render();
      return;
    }
    if (action === 'peer-consent') {
      const origin = actEl.dataset.origin;
      const decision = actEl.dataset.decision;
      const replay = actEl.dataset.replay;
      ctx.state.peerConsents[origin] = decision;
      saveState(ctx.state);
      if (decision === 'deny') {
        showToast(`Denied external requests to ${origin}.`, 'warn');
        render();
      } else {
        showToast(`Approved ${origin} (${decision === 'allow_once' ? 'once' : 'session'}). Contacting peer...`, 'success');
        if (replay) await runCommandQuery(replay);
        else render();
      }
      return;
    }
    if (action === 'set-peer-consent') {
      ctx.state.peerConsents[actEl.dataset.origin] = actEl.dataset.decision;
      saveState(ctx.state);
      showToast(`Updated consent for ${actEl.dataset.origin} to "${actEl.dataset.decision}".`, 'success');
      render();
      return;
    }
    if (action === 'remove-peer') {
      ctx.state.peers = ctx.state.peers.filter((p) => p.id !== actEl.dataset.id);
      saveState(ctx.state);
      showToast('Removed peer network.', 'info');
      render();
      return;
    }
    if (action === 'inspect-peer') {
      try {
        showToast('Fetching peer manifest & network JSON over CORS...', 'info');
        const info = await inspectPeerManifest(actEl.dataset.manifest, { timeoutMs: ctx.state.settings.timeoutMs });
        ctx.inspectedPeerJson = JSON.stringify({ manifest: info.manifest, network: info.network }, null, 2);
        showToast(`Validated ${info.manifest.site.name} (${info.network.agents.length} agents).`, 'success');
      } catch (err) {
        ctx.inspectedPeerJson = `CORS / Validation Error:\n${err.message}`;
        showToast(`Inspection failed: ${err.message}`, 'warn');
      }
      render();
      return;
    }
    if (action === 'select-node') {
      ctx.selectedNodeId = actEl.dataset.node;
      render();
      return;
    }
    if (action === 'clear-explorer-filters') {
      ctx.explorerFilters = { search: '', category: '', eligibility: '', deadline: '', source: '', sort: 'fit' };
      render();
      return;
    }
    if (action === 'app-tab') {
      ctx.appStatusTab = actEl.dataset.tab;
      render();
      return;
    }
    if (action === 'remove-app') {
      ctx.state.applications = ctx.state.applications.filter((a) => a.opportunityId !== actEl.dataset.id);
      saveState(ctx.state);
      showToast('Removed from tracker.', 'info');
      render();
      return;
    }
    if (action === 'save-prep-draft') {
      const app = ctx.state.applications.find((a) => a.opportunityId === actEl.dataset.id);
      const area = document.getElementById('prep-draft-area');
      if (app && area) {
        app.prep.draftOutline = area.value;
        saveState(ctx.state);
        showToast('Draft saved locally.', 'success');
      }
      return;
    }
    if (action === 'confirm-mark-applied') {
      const confirmed = window.confirm('Confirm that you personally reviewed and submitted this application on the official portal. Opportunity OS never submits automatically.');
      if (!confirmed) return;
      const app = ctx.state.applications.find((a) => a.opportunityId === actEl.dataset.id);
      if (app) {
        app.status = 'Applied';
        saveState(ctx.state);
        showToast('Marked as Applied.', 'success');
        closeModal();
        render();
      }
      return;
    }
    if (action === 'toggle-ob-pill') {
      const group = actEl.dataset.group;
      const val = actEl.dataset.val;
      const list = ctx.onboardingDraft[group] || [];
      if (list.includes(val)) ctx.onboardingDraft[group] = list.filter((x) => x !== val);
      else ctx.onboardingDraft[group] = [...list, val];
      render();
      return;
    }
    if (action === 'ob-next') {
      captureOnboardingStepInputs();
      ctx.onboardingStep = Math.min(3, ctx.onboardingStep + 1);
      render();
      return;
    }
    if (action === 'ob-back') {
      captureOnboardingStepInputs();
      ctx.onboardingStep = Math.max(1, ctx.onboardingStep - 1);
      render();
      return;
    }
    if (action === 'ob-finish') {
      captureOnboardingStepInputs();
      ctx.state.profile = ctx.onboardingDraft;
      ctx.state.onboarded = true;
      saveState(ctx.state);
      showToast('Profile saved! Welcome to Opportunity OS.', 'success');
      navigate('dashboard');
      return;
    }
    if (action === 'load-demo-profile') {
      ctx.state.profile = createDemoProfile();
      saveState(ctx.state);
      showToast('Demo student profile restored.', 'success');
      render();
      return;
    }
    if (action === 'export-data') {
      const blob = new Blob([JSON.stringify({ profile: ctx.state.profile, applications: ctx.state.applications, peerConsents: ctx.state.peerConsents }, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'opportunity-os-export.json';
      a.click();
      URL.revokeObjectURL(url);
      showToast('Exported profile & applications (API keys excluded).', 'success');
      return;
    }
    if (action === 'reset-all') {
      if (!window.confirm('Clear all locally saved Opportunity OS data, including profile, applications, and consents?')) return;
      ctx.state = resetAllData();
      ctx.apiKey = '';
      showToast('All local data cleared.', 'info');
      navigate('landing');
      return;
    }
  });

  document.addEventListener('change', (e) => {
    const t = e.target;
    if (t.id === 'exp-category') { ctx.explorerFilters.category = t.value; render(); }
    else if (t.id === 'exp-eligibility') { ctx.explorerFilters.eligibility = t.value; render(); }
    else if (t.id === 'exp-deadline') { ctx.explorerFilters.deadline = t.value; render(); }
    else if (t.id === 'exp-source') { ctx.explorerFilters.source = t.value; render(); }
    else if (t.id === 'exp-sort') { ctx.explorerFilters.sort = t.value; render(); }
    else if (t.dataset.action === 'change-app-status') {
      const app = ctx.state.applications.find((a) => a.opportunityId === t.dataset.id);
      if (app) {
        app.status = t.value;
        saveState(ctx.state);
        showToast(`Status updated to ${t.value}.`, 'success');
        render();
      }
    } else if (t.dataset.action === 'toggle-checklist') {
      const app = ctx.state.applications.find((a) => a.opportunityId === t.dataset.id);
      const item = app?.prep?.checklist?.find((c) => c.id === t.dataset.item);
      if (item) {
        item.done = t.checked;
        saveState(ctx.state);
      }
    } else if (t.dataset.action === 'set-peer-consent-select') {
      ctx.state.peerConsents[t.dataset.origin] = t.value;
      saveState(ctx.state);
      showToast(`Consent policy updated for ${t.dataset.origin}.`, 'success');
    } else if (t.id === 'st-preset') {
      const preset = PRESET_ENDPOINTS[t.value];
      if (preset && preset.baseUrl) {
        document.getElementById('st-base').value = preset.baseUrl;
        document.getElementById('st-model').value = preset.model;
      }
    } else if (t.name === 'pf-cats') {
      t.closest('.check-pill')?.classList.toggle('selected', t.checked);
    }
  });

  document.addEventListener('input', (e) => {
    if (e.target.id === 'exp-search') {
      ctx.explorerFilters.search = e.target.value;
      const pos = e.target.selectionStart;
      render();
      const next = document.getElementById('exp-search');
      if (next) {
        next.focus();
        next.setSelectionRange(pos, pos);
      }
    }
  });

  document.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (e.target.id === 'cc-form') {
      const input = document.getElementById('cc-input');
      const val = input.value;
      input.value = '';
      await runCommandQuery(val);
    } else if (e.target.id === 'profile-form') {
      const cats = [...document.querySelectorAll('input[name="pf-cats"]:checked')].map((el) => el.value);
      ctx.state.profile = {
        ...ctx.state.profile,
        name: document.getElementById('pf-name').value.trim(),
        educationLevel: document.getElementById('pf-level').value,
        institution: document.getElementById('pf-inst').value.trim(),
        graduationYear: Number(document.getElementById('pf-grad').value) || null,
        location: document.getElementById('pf-loc').value.trim(),
        age: document.getElementById('pf-age').value !== '' ? Number(document.getElementById('pf-age').value) : '',
        skills: document.getElementById('pf-skills').value.split(',').map((s) => s.trim()).filter(Boolean),
        interests: document.getElementById('pf-interests').value.split(',').map((s) => s.trim()).filter(Boolean),
        careerGoals: document.getElementById('pf-goals').value.trim(),
        opportunityCategories: cats,
        resumeReady: document.getElementById('pf-resume').checked
      };
      saveState(ctx.state);
      showToast('Student profile saved locally.', 'success');
      render();
    } else if (e.target.id === 'add-project-form') {
      const name = document.getElementById('new-proj-name').value.trim();
      const description = document.getElementById('new-proj-desc').value.trim();
      if (!name) return;
      ctx.state.profile.projects = [...(ctx.state.profile.projects || []), { id: `proj-${Date.now()}`, name, description }];
      saveState(ctx.state);
      showToast('Project added to profile.', 'success');
      render();
    } else if (e.target.id === 'add-peer-form') {
      const url = document.getElementById('new-peer-url').value.trim();
      try {
        const info = await inspectPeerManifest(url, { timeoutMs: ctx.state.settings.timeoutMs });
        if (ctx.state.peers.some((p) => p.origin === info.origin)) {
          showToast('That peer origin is already registered.', 'warn');
          return;
        }
        ctx.state.peers.push({
          id: `peer-${Date.now()}`,
          name: info.manifest.site.name,
          origin: info.origin,
          manifestUrl: url,
          description: info.manifest.site.description || 'Connected external agentic website.',
          enabled: true,
          builtIn: false
        });
        ctx.state.peerConsents[info.origin] = 'ask';
        ctx.inspectedPeerJson = JSON.stringify({ manifest: info.manifest, network: info.network }, null, 2);
        saveState(ctx.state);
        showToast(`Verified & added peer "${info.manifest.site.name}".`, 'success');
        render();
      } catch (err) {
        showToast(`Could not connect peer: ${err.message}`, 'warn');
      }
    } else if (e.target.id === 'settings-llm-form') {
      const persist = document.getElementById('st-persist-key').checked;
      const newKey = document.getElementById('st-key').value.trim();
      ctx.state.settings = {
        ...ctx.state.settings,
        llm: {
          mode: document.getElementById('st-mode').value,
          providerPreset: document.getElementById('st-preset').value,
          baseUrl: document.getElementById('st-base').value.trim(),
          model: document.getElementById('st-model').value.trim(),
          persistKeyLocally: persist
        },
        maxSteps: Number(document.getElementById('st-steps').value) || 12,
        maxDelegations: Number(document.getElementById('st-delegations').value) || 10,
        timeoutMs: Number(document.getElementById('st-timeout').value) || 15000,
        dataOnlySafeMode: document.getElementById('st-data-only').checked
      };
      ctx.apiKey = newKey;
      saveVisitorApiKey(newKey, persist);
      saveState(ctx.state);
      showToast('Settings saved locally (API key never sent to peer networks).', 'success');
      render();
    }
  });

  window.addEventListener('hashchange', () => {
    ctx.route = parseRoute();
    render();
  });
}

async function init() {
  try {
    const [manifestRes, netRes, dataRes] = await Promise.all([
      fetch('./agent-manifest.json'),
      fetch('./network/agent-network.json'),
      fetch('./data/demo-opportunities.json')
    ]);
    ctx.localManifest = await manifestRes.json();
    ctx.localNetworkDef = await netRes.json();
    const data = await dataRes.json();
    ctx.localOpportunities = (data.opportunities || [])
      .map((item) => sanitizeOpportunity(item, 'local', item.originalSource))
      .filter(Boolean);
  } catch (err) {
    showToast(`Failed to load local agent files: ${err.message}`, 'warn');
  }

  ctx.route = parseRoute();
  bindEvents();
  render();
}

init();

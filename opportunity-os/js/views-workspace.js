import { escapeHtml } from '../runtime/schemas.js';
import { daysUntil, runApplicationPrepAgent, runStudentProfileAgent } from '../runtime/agents.js';
import { APPLICATION_STATUSES, OPPORTUNITY_CATEGORIES } from './store.js';

/* -------------------------------------------------------------------------- */
/* 6. MY APPLICATIONS (+ Prep Workspace)                                      */
/* -------------------------------------------------------------------------- */
export function renderApplications(ctx) {
  const activeTab = ctx.appStatusTab || 'All';
  const apps = ctx.state.applications || [];
  const oppMap = new Map([...ctx.localOpportunities, ...(ctx.state.cachedPeerOpportunities || [])].map((o) => [o.id, o]));

  const filtered = apps.filter((a) => activeTab === 'All' || a.status === activeTab);

  return `
  <div class="page-wrap">
    <div class="page-head">
      <div>
        <h1>My Applications</h1>
        <p class="sub">Track saved opportunities, preparation checklists, and draft outlines. Applications are never submitted automatically.</p>
      </div>
      <button type="button" class="btn btn-primary" data-nav="explorer">Discover More</button>
    </div>

    <div class="kanban-tabs">
      ${['All', ...APPLICATION_STATUSES]
        .map((st) => {
          const count = st === 'All' ? apps.length : apps.filter((a) => a.status === st).length;
          return `<button type="button" class="tab-btn ${activeTab === st ? 'active' : ''}" data-action="app-tab" data-tab="${escapeHtml(st)}">${escapeHtml(st)} (${count})</button>`;
        })
        .join('')}
    </div>

    ${
      filtered.length === 0
        ? `<div class="card" style="text-align:center; padding:38px;">
            <h3 style="margin-bottom:8px;">No applications in "${escapeHtml(activeTab)}"</h3>
            <p class="small muted" style="margin-bottom:14px;">Save opportunities from the Explorer or AI Command Centre to track deadlines and prepare drafts.</p>
            <button type="button" class="btn btn-secondary" data-nav="explorer">Browse Opportunities</button>
          </div>`
        : `<div class="stack">
            ${filtered
              .map((app) => {
                const opp = oppMap.get(app.opportunityId) || app.snapshot;
                if (!opp) return '';
                const days = daysUntil(opp.deadline);
                const prep = app.prep || runApplicationPrepAgent({ opportunity: opp, profile: ctx.state.profile });
                const doneCount = (prep.checklist || []).filter((c) => c.done).length;
                return `
                  <div class="card">
                    <div class="row-between" style="align-items:flex-start;">
                      <div>
                        <div class="row" style="gap:6px; margin-bottom:5px;">
                          <span class="tag">${escapeHtml(opp.category)}</span>
                          <span class="badge ${days != null && days <= 14 ? 'badge-demo' : 'badge-local'}">
                            Deadline: ${escapeHtml(opp.deadline)}${days != null ? ` (${days}d)` : ''}
                          </span>
                          <span class="small muted">Checklist ${doneCount}/${prep.checklist.length}</span>
                        </div>
                        <h3 style="font-size:17px;">${escapeHtml(opp.name)}</h3>
                        <p class="small muted">${escapeHtml(opp.organiser)} · Source: ${escapeHtml(opp.originalSource)}</p>
                      </div>
                      <div class="row" style="gap:8px;">
                        <select data-action="change-app-status" data-id="${escapeHtml(app.opportunityId)}" style="width:auto; font-size:12.5px; padding:6px 10px;">
                          ${APPLICATION_STATUSES.map((s) => `<option value="${escapeHtml(s)}" ${app.status === s ? 'selected' : ''}>${escapeHtml(s)}</option>`).join('')}
                        </select>
                        <button type="button" class="btn btn-primary btn-sm" data-action="open-prep" data-id="${escapeHtml(app.opportunityId)}">Prep Workspace</button>
                        <button type="button" class="btn btn-ghost btn-sm" data-action="remove-app" data-id="${escapeHtml(app.opportunityId)}">Remove</button>
                      </div>
                    </div>
                  </div>`;
              })
              .join('')}
          </div>`
    }
  </div>`;
}

/* -------------------------------------------------------------------------- */
/* 7. STUDENT PROFILE                                                         */
/* -------------------------------------------------------------------------- */
export function renderProfile(ctx) {
  const p = ctx.state.profile;
  const allOpps = [...ctx.localOpportunities, ...(ctx.state.cachedPeerOpportunities || [])];
  const insights = runStudentProfileAgent({ profile: p, opportunities: allOpps });

  return `
  <div class="page-wrap">
    <div class="page-head">
      <div>
        <h1>Student Profile</h1>
        <p class="sub">Stored strictly in your browser’s local storage. Used locally by Profile, Eligibility, Strategist, and Application Prep agents.</p>
      </div>
      <span class="badge badge-eligible">Completeness: ${insights.completeness}%</span>
    </div>

    <div class="grid-2" style="grid-template-columns: 1.4fr 0.8fr; align-items:start;">
      <form id="profile-form" class="card stack">
        <h3>Academic &amp; Personal Information</h3>
        <div class="grid-2">
          <div class="field">
            <label for="pf-name">Full Name</label>
            <input id="pf-name" type="text" value="${escapeHtml(p.name)}" />
          </div>
          <div class="field">
            <label for="pf-level">Education Level</label>
            <select id="pf-level">
              ${['Undergraduate', 'Postgraduate', 'PhD', 'Recent Graduate', 'High School']
                .map((lvl) => `<option ${p.educationLevel === lvl ? 'selected' : ''}>${lvl}</option>`)
                .join('')}
            </select>
          </div>
          <div class="field">
            <label for="pf-inst">Institution</label>
            <input id="pf-inst" type="text" value="${escapeHtml(p.institution)}" />
          </div>
          <div class="field">
            <label for="pf-grad">Graduation Year</label>
            <input id="pf-grad" type="number" value="${escapeHtml(p.graduationYear || '')}" />
          </div>
          <div class="field">
            <label for="pf-loc">Location</label>
            <input id="pf-loc" type="text" value="${escapeHtml(p.location)}" />
          </div>
          <div class="field">
            <label for="pf-age">Age (optional)</label>
            <input id="pf-age" type="number" min="13" max="99" value="${escapeHtml(p.age ?? '')}" />
          </div>
        </div>

        <div class="divider"></div>
        <div class="field">
          <label for="pf-skills">Skills (comma-separated)</label>
          <input id="pf-skills" type="text" value="${escapeHtml((p.skills || []).join(', '))}" />
        </div>
        <div class="field">
          <label for="pf-interests">Interests (comma-separated)</label>
          <input id="pf-interests" type="text" value="${escapeHtml((p.interests || []).join(', '))}" />
        </div>
        <div class="field">
          <label for="pf-goals">Career Objectives</label>
          <textarea id="pf-goals">${escapeHtml(p.careerGoals)}</textarea>
        </div>
        <div class="field">
          <label>Preferred Opportunity Categories</label>
          <div class="check-grid">
            ${OPPORTUNITY_CATEGORIES.map(
              (c) => `<label class="check-pill ${(p.opportunityCategories || []).includes(c) ? 'selected' : ''}">
                <input type="checkbox" name="pf-cats" value="${escapeHtml(c)}" ${(p.opportunityCategories || []).includes(c) ? 'checked' : ''} style="display:none;" />
                ${escapeHtml(c)}
              </label>`
            ).join('')}
          </div>
        </div>
        <div class="row" style="gap:8px;">
          <input type="checkbox" id="pf-resume" ${p.resumeReady ? 'checked' : ''} style="width:auto;" />
          <label for="pf-resume" class="small">I have an up-to-date resume / CV ready</label>
        </div>

        <div class="divider"></div>
        <div class="row-between">
          <button type="button" class="btn btn-secondary btn-sm" data-action="load-demo-profile">Restore Demo Profile</button>
          <button type="submit" class="btn btn-primary">Save Profile</button>
        </div>
      </form>

      <div class="stack">
        <div class="card stack">
          <h3>Skill Gap Analysis</h3>
          <p class="small muted">Computed locally by <code>student_profile_agent</code> across loaded opportunities.</p>
          ${
            insights.skillGaps.length === 0
              ? `<p class="small muted">No major gaps detected right now.</p>`
              : insights.skillGaps
                  .map(
                    (g) => `<div class="row-between small" style="padding:7px 10px; background:var(--bg); border-radius:8px;">
                      <strong>${escapeHtml(g.skill)}</strong>
                      <span class="badge ${g.isRequired ? 'badge-demo' : 'badge-local'}">${g.isRequired ? 'Required' : 'Preferred'} (${g.count})</span>
                    </div>`
                  )
                  .join('')
          }
        </div>

        <div class="card stack">
          <h3>Experience &amp; Projects</h3>
          <div class="small" style="font-weight:700;">Experience</div>
          ${(p.experience || []).length === 0 ? `<p class="small muted">No experience entries yet.</p>` : (p.experience || []).map((e) => `<div class="small" style="background:var(--bg); padding:9px; border-radius:8px;"><strong>${escapeHtml(e.role)}</strong> · ${escapeHtml(e.org)}<div class="muted">${escapeHtml(e.summary)}</div></div>`).join('')}
          <div class="small" style="font-weight:700; margin-top:6px;">Projects</div>
          ${(p.projects || []).length === 0 ? `<p class="small muted">No project entries yet.</p>` : (p.projects || []).map((pr) => `<div class="small" style="background:var(--bg); padding:9px; border-radius:8px;"><strong>${escapeHtml(pr.name)}</strong><div class="muted">${escapeHtml(pr.description)}</div></div>`).join('')}
          <div class="divider"></div>
          <form id="add-project-form" class="stack" style="gap:8px;">
            <input id="new-proj-name" type="text" placeholder="Project name" required />
            <input id="new-proj-desc" type="text" placeholder="Brief factual description" required />
            <button type="submit" class="btn btn-secondary btn-sm">Add Project</button>
          </form>
        </div>
      </div>
    </div>
  </div>`;
}

/* -------------------------------------------------------------------------- */
/* 9. SETTINGS                                                                */
/* -------------------------------------------------------------------------- */
export function renderSettings(ctx) {
  const s = ctx.state.settings;
  const llm = s.llm;

  return `
  <div class="page-wrap" style="max-width:860px;">
    <div class="page-head">
      <div>
        <h1>Settings &amp; Privacy</h1>
        <p class="sub">Visitor-controlled LLM provider configuration, execution bounds, and external peer permissions.</p>
      </div>
    </div>

    <div class="stack" style="gap:18px;">
      <form id="settings-llm-form" class="card stack">
        <div class="row-between">
          <h3>AI Provider &amp; API Key (Visitor-Controlled)</h3>
          <span class="badge ${llm.mode === 'openai-compatible' && ctx.apiKey ? 'badge-possibly' : 'badge-local'}">
            ${llm.mode === 'openai-compatible' && ctx.apiKey ? 'API Key Configured' : 'Local Rule-Based Engine'}
          </span>
        </div>
        <p class="small muted">
          API keys stay strictly inside your browser storage and are <strong>never</strong> written into public network files or sent to external peer networks.
        </p>

        <div class="grid-2">
          <div class="field">
            <label for="st-mode">Execution Mode</label>
            <select id="st-mode">
              <option value="local-rule-engine" ${llm.mode === 'local-rule-engine' ? 'selected' : ''}>Local Rule-Based Engine (No API Key)</option>
              <option value="openai-compatible" ${llm.mode === 'openai-compatible' ? 'selected' : ''}>OpenAI-Compatible LLM API</option>
            </select>
          </div>
          <div class="field">
            <label for="st-preset">Provider Preset</label>
            <select id="st-preset">
              <option value="openai" ${llm.providerPreset === 'openai' ? 'selected' : ''}>OpenAI</option>
              <option value="openrouter" ${llm.providerPreset === 'openrouter' ? 'selected' : ''}>OpenRouter</option>
              <option value="groq" ${llm.providerPreset === 'groq' ? 'selected' : ''}>Groq</option>
              <option value="ollama" ${llm.providerPreset === 'ollama' ? 'selected' : ''}>Ollama (Local)</option>
              <option value="custom" ${llm.providerPreset === 'custom' ? 'selected' : ''}>Custom OpenAI-Compatible</option>
            </select>
          </div>
          <div class="field">
            <label for="st-base">API Base URL</label>
            <input id="st-base" type="url" value="${escapeHtml(llm.baseUrl)}" placeholder="https://api.openai.com/v1" />
          </div>
          <div class="field">
            <label for="st-model">Model</label>
            <input id="st-model" type="text" value="${escapeHtml(llm.model)}" placeholder="gpt-4o-mini" />
          </div>
        </div>

        <div class="field">
          <label for="st-key">API Key (visitor-only)</label>
          <input id="st-key" type="password" value="${escapeHtml(ctx.apiKey || '')}" placeholder="sk-... (optional in Local Rule-Based mode)" autocomplete="off" />
        </div>
        <div class="row" style="gap:8px;">
          <input type="checkbox" id="st-persist-key" ${llm.persistKeyLocally ? 'checked' : ''} style="width:auto;" />
          <label for="st-persist-key" class="small">Persist API key in localStorage (unchecked = sessionStorage only, cleared when tab closes)</label>
        </div>

        <div class="divider"></div>
        <h3>Bounded Execution Limits</h3>
        <div class="grid-3">
          <div class="field">
            <label for="st-steps">Max Steps</label>
            <input id="st-steps" type="number" min="2" max="20" value="${escapeHtml(s.maxSteps)}" />
          </div>
          <div class="field">
            <label for="st-delegations">Max Delegations</label>
            <input id="st-delegations" type="number" min="1" max="15" value="${escapeHtml(s.maxDelegations)}" />
          </div>
          <div class="field">
            <label for="st-timeout">Timeout (ms)</label>
            <input id="st-timeout" type="number" min="2000" max="30000" step="1000" value="${escapeHtml(s.timeoutMs)}" />
          </div>
        </div>

        <div class="row" style="gap:8px;">
          <input type="checkbox" id="st-data-only" ${s.dataOnlySafeMode ? 'checked' : ''} style="width:auto;" />
          <label for="st-data-only" class="small"><strong>Data-Only Safe Mode:</strong> Fetch peer JSON catalogs only without dynamically importing remote peer JS runtime modules.</label>
        </div>

        <div class="row" style="justify-content:flex-end;">
          <button type="submit" class="btn btn-primary">Save Settings</button>
        </div>
      </form>

      <div class="card stack">
        <h3>External Peer Permissions</h3>
        ${ctx.state.peers
          .map((p) => {
            const consent = ctx.state.peerConsents[p.origin] || 'ask';
            return `
              <div class="row-between" style="padding:10px 12px; background:var(--bg); border-radius:10px;">
                <div>
                  <strong>${escapeHtml(p.name)}</strong>
                  <div class="small muted"><code>${escapeHtml(p.origin)}</code></div>
                </div>
                <select data-action="set-peer-consent-select" data-origin="${escapeHtml(p.origin)}" style="width:auto;">
                  <option value="ask" ${consent === 'ask' ? 'selected' : ''}>Ask before contacting</option>
                  <option value="allow_session" ${consent === 'allow_session' ? 'selected' : ''}>Allow this session</option>
                  <option value="deny" ${consent === 'deny' ? 'selected' : ''}>Always deny</option>
                </select>
              </div>`;
          })
          .join('')}
      </div>

      <div class="card stack">
        <h3>Data Management</h3>
        <p class="small muted">Export your structured profile and saved applications, or clear all local browser data.</p>
        <div class="row">
          <button type="button" class="btn btn-secondary" data-action="export-data">Export My Data (JSON)</button>
          <button type="button" class="btn btn-danger" data-action="reset-all">Clear All Local Data</button>
        </div>
      </div>
    </div>
  </div>`;
}

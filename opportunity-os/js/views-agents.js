import { escapeHtml } from '../runtime/schemas.js';
import { eligibilityBadgeClass } from './views-core.js';

const AGENT_NODES = [
  { id: 'opportunity_orchestrator', label: 'Orchestrator', role: 'Front Agent', x: 350, y: 55, w: 156, h: 48, type: 'front' },
  { id: 'opportunity_scout', label: 'Opportunity Scout', role: 'Discovery & Peer Loader', x: 110, y: 165, w: 160, h: 48, type: 'core' },
  { id: 'student_profile_agent', label: 'Student Profile', role: 'Personal Intelligence', x: 280, y: 165, w: 146, h: 48, type: 'core' },
  { id: 'eligibility_agent', label: 'Eligibility Agent', role: 'Qualification Rules', x: 438, y: 165, w: 146, h: 48, type: 'core' },
  { id: 'opportunity_strategist', label: 'Strategist', role: '5-Factor Ranking', x: 598, y: 165, w: 136, h: 48, type: 'core' },
  { id: 'application_prep_agent', label: 'Application Prep', role: 'Checklists & Drafts', x: 360, y: 270, w: 154, h: 48, type: 'core' },
  { id: 'deadline_progress_agent', label: 'Deadline & Progress', role: 'Tracker & Reminders', x: 545, y: 270, w: 164, h: 48, type: 'core' }
];

/* -------------------------------------------------------------------------- */
/* 5. AI COMMAND CENTRE                                                       */
/* -------------------------------------------------------------------------- */
export function renderCommandCentre(ctx) {
  const history = ctx.state.chatHistory || [];
  const trace = ctx.state.lastTrace || [];
  const llmActive = ctx.state.settings.llm.mode === 'openai-compatible' && Boolean(ctx.apiKey);

  return `
  <div class="page-wrap">
    <div class="page-head">
      <div>
        <h1>AI Command Centre</h1>
        <p class="sub">Interact directly with <code>opportunity_orchestrator</code>. Watch real delegation, consent gates, and cross-origin peer execution.</p>
      </div>
      <div class="row">
        <span class="badge ${llmActive ? 'badge-possibly' : 'badge-local'}">
          ${llmActive ? `LLM: ${escapeHtml(ctx.state.settings.llm.model)}` : 'Engine: Local Rule-Based (No Key Required)'}
        </span>
        <button type="button" class="btn btn-ghost btn-sm" data-action="clear-chat">Clear Chat</button>
      </div>
    </div>

    <div class="cc-layout">
      <div class="card stack" style="gap:14px;">
        <div class="row" style="gap:7px;">
          <button type="button" class="prompt-chip" data-action="run-preset-query" data-query="Find suitable AI hackathons">★ Find suitable AI hackathons (Peer Demo)</button>
          <button type="button" class="prompt-chip" data-action="run-preset-query" data-query="Find internships and fellowships for my profile">Internships &amp; fellowships</button>
          <button type="button" class="prompt-chip" data-action="run-preset-query" data-query="What are my top skill gaps?">Analyze skill gaps</button>
          <button type="button" class="prompt-chip" data-action="run-preset-query" data-query="Draft an application statement and checklist">Prepare application draft</button>
          <button type="button" class="prompt-chip" data-action="run-preset-query" data-query="Show my urgent deadlines">Check deadlines</button>
        </div>

        <div class="cc-messages" id="cc-messages">
          ${
            history.length === 0
              ? `<div class="msg msg-agent" style="background:var(--bg);">
                  <div class="msg-agent-head">
                    <strong>opportunity_orchestrator</strong>
                    <span>Ready · 7 agents online</span>
                  </div>
                  <p>Ask me to discover opportunities, evaluate eligibility, compare options, check deadlines, or draft application outlines.</p>
                  <p class="small muted" style="margin-top:8px;">
                    <strong>Recommended interoperability test:</strong> Click <em>“Find suitable AI hackathons”</em> above. Scout will find 0 exact local matches, pause for your explicit consent, then fetch and execute the independent <strong>Opportunity Exchange</strong> network on <code>localhost:4174</code> over CORS.
                  </p>
                </div>`
              : history
                  .map((item) => {
                    if (item.role === 'user') {
                      return `<div class="msg msg-user">${escapeHtml(item.text)}</div>`;
                    }
                    const res = item.result || {};
                    const recs = res.recommendations || [];
                    const consents = res.consentRequests || [];
                    const peerMeta = res.peerResultsMeta || [];

                    return `
                      <div class="msg msg-agent">
                        <div class="msg-agent-head">
                          <div class="row" style="gap:6px;">
                            <strong style="color:var(--navy);">opportunity_orchestrator</strong>
                            ${(res.agentsInvolved || []).map((a) => `<span class="tag" style="font-size:10.5px;">${escapeHtml(a)}</span>`).join('')}
                          </div>
                          <span>${res.elapsedMs != null ? `${res.elapsedMs}ms` : ''}</span>
                        </div>
                        <p style="white-space:pre-line;">${escapeHtml(res.summary || item.text || '')}</p>

                        ${peerMeta
                          .map((pm) =>
                            pm.error
                              ? `<div class="small" style="margin-top:10px; padding:9px 11px; border-radius:8px; background:var(--rose-soft); color:var(--rose);">
                                  <strong>Peer Error (${escapeHtml(pm.peerName)}):</strong> ${escapeHtml(pm.error)}
                                  <div class="muted" style="color:var(--rose); margin-top:2px;">Make sure the dual-origin server is running so ${escapeHtml(pm.origin)} serves CORS headers.</div>
                                </div>`
                              : `<div class="small" style="margin-top:10px; padding:9px 11px; border-radius:8px; background:#e8f2f2; color:#145357;">
                                  <strong>Peer Executed:</strong> ${escapeHtml(pm.peerName)} (<code>${escapeHtml(pm.origin)}</code>) · Mode: <code>${escapeHtml(pm.executionMode)}</code> · Front Agent: <code>${escapeHtml(pm.frontAgent)}</code> · ${pm.count} result(s) in ${pm.elapsedMs}ms
                                </div>`
                          )
                          .join('')}

                        ${consents
                          .map(
                            (c) => `
                          <div class="consent-card">
                            <h4>External Agent Network Consent Required</h4>
                            <p class="small">${escapeHtml(c.reason)}</p>
                            <div class="consent-meta">
                              <span><strong>Peer Network:</strong> ${escapeHtml(c.peerName)} (<code>${escapeHtml(c.origin)}</code>)</span>
                              <span><strong>Manifest:</strong> <code>${escapeHtml(c.manifestUrl)}</code></span>
                              <span><strong>Capability:</strong> <code>${escapeHtml(c.requestedCapability)}</code></span>
                              <span><strong>Data shared:</strong> ${escapeHtml(c.dataShared)}</span>
                            </div>
                            <div class="row">
                              <button type="button" class="btn btn-primary btn-sm" data-action="peer-consent" data-decision="allow_session" data-origin="${escapeHtml(c.origin)}" data-replay="${escapeHtml(item.replayQuery || '')}">Allow for Session &amp; Query</button>
                              <button type="button" class="btn btn-secondary btn-sm" data-action="peer-consent" data-decision="allow_once" data-origin="${escapeHtml(c.origin)}" data-replay="${escapeHtml(item.replayQuery || '')}">Allow Once</button>
                              <button type="button" class="btn btn-danger btn-sm" data-action="peer-consent" data-decision="deny" data-origin="${escapeHtml(c.origin)}" data-replay="">Deny</button>
                            </div>
                          </div>`
                          )
                          .join('')}

                        ${
                          recs.length > 0
                            ? `<div class="stack" style="gap:10px; margin-top:12px;">
                                ${recs
                                  .slice(0, 5)
                                  .map(
                                    (r) => `
                                  <div class="card card-tight" style="background:var(--bg); box-shadow:none;">
                                    <div class="row-between">
                                      <div style="min-width:0;">
                                        <div class="row" style="gap:6px; margin-bottom:3px;">
                                          <span class="badge ${eligibilityBadgeClass(r.eligibility.status)}">${escapeHtml(r.eligibility.status)}</span>
                                          <span class="badge ${r.opportunity.sourceOrigin === 'local' ? 'badge-local' : 'badge-peer'}">${escapeHtml(r.opportunity.originalSource)}</span>
                                          <span class="small muted">Fit <strong>${r.scores.total}/100</strong></span>
                                        </div>
                                        <strong style="font-size:14px;">${escapeHtml(r.opportunity.name)}</strong>
                                      </div>
                                      <div class="row" style="gap:6px;">
                                        <button type="button" class="btn btn-secondary btn-sm" data-action="open-detail" data-id="${escapeHtml(r.opportunity.id)}">Details</button>
                                        <button type="button" class="btn btn-primary btn-sm" data-action="quick-save" data-id="${escapeHtml(r.opportunity.id)}">Save</button>
                                      </div>
                                    </div>
                                    <div class="small muted" style="margin-top:5px;">
                                      <strong>Fact:</strong> Deadline ${escapeHtml(r.opportunity.deadline)} · ${escapeHtml(r.eligibility.explanation)}
                                    </div>
                                    <div class="small" style="margin-top:3px; color:var(--ink-secondary);">
                                      <strong>Recommendation:</strong> ${escapeHtml(r.subjectiveRecommendation)}
                                    </div>
                                  </div>`
                                  )
                                  .join('')}
                              </div>`
                            : ''
                        }

                        ${
                          res.prepDraft
                            ? `<div style="margin-top:12px;">
                                <div class="small" style="font-weight:700; margin-bottom:6px;">Prepared Draft Outline (Non-Fabricated — Requires Manual Review)</div>
                                <pre class="code-box">${escapeHtml(res.prepDraft.draftOutline)}</pre>
                                <div class="row" style="margin-top:8px;">
                                  <button type="button" class="btn btn-secondary btn-sm" data-action="open-prep" data-id="${escapeHtml(res.prepDraft.opportunity.id)}">Open Full Prep Workspace</button>
                                </div>
                              </div>`
                            : ''
                        }
                      </div>`;
                  })
                  .join('')
          }
        </div>

        <form id="cc-form" class="row" style="flex-wrap:nowrap; gap:10px; border-top:1px solid var(--border); padding-top:12px;">
          <input type="text" id="cc-input" placeholder="Ask Opportunity Orchestrator (e.g. Find suitable AI hackathons)..." autocomplete="off" ${ctx.isRunningAgent ? 'disabled' : ''} />
          <button type="submit" class="btn btn-primary" ${ctx.isRunningAgent ? 'disabled' : ''}>
            ${ctx.isRunningAgent ? 'Running...' : 'Send'}
          </button>
        </form>
      </div>

      <aside class="card trace-panel stack">
        <div class="row-between">
          <h3>Agent Activity &amp; Trace</h3>
          <span class="badge badge-navy">${trace.length} events</span>
        </div>
        <p class="small muted">Every delegation hop, consent gate, peer call, and validation step is recorded here.</p>
        <div class="divider"></div>
        <div class="stack" style="gap:9px; max-height:520px; overflow-y:auto;">
          ${
            trace.length === 0
              ? `<p class="small muted">No runs yet. Send a message to inspect live agent-to-agent delegation.</p>`
              : trace
                  .map((t) => {
                    const cls =
                      t.action.includes('consent')
                        ? 'consent'
                        : t.action.includes('peer')
                        ? 'active-peer'
                        : '';
                    return `
                      <div class="trace-item ${cls}">
                        <div class="row-between" style="gap:6px;">
                          <span class="trace-agent">${escapeHtml(t.agent)}${t.target ? ` → ${escapeHtml(t.target)}` : ''}</span>
                          <span class="muted" style="font-size:10.5px;">${t.elapsedMs ?? 0}ms</span>
                        </div>
                        <div class="trace-detail">${escapeHtml(t.detail)}</div>
                      </div>`;
                  })
                  .join('')
          }
        </div>
      </aside>
    </div>
  </div>`;
}

/* -------------------------------------------------------------------------- */
/* 8. AGENT NETWORK EXPLORER                                                  */
/* -------------------------------------------------------------------------- */
export function renderAgentNetwork(ctx) {
  const netDef = ctx.localNetworkDef;
  const agents = netDef?.agents || [];
  const selectedId = ctx.selectedNodeId || 'opportunity_orchestrator';
  const selectedAgent = agents.find((a) => a.name === selectedId);
  const selectedPeer = ctx.state.peers.find((p) => p.id === selectedId);

  return `
  <div class="page-wrap">
    <div class="page-head">
      <div>
        <h1>Agent Network Explorer</h1>
        <p class="sub">Inspect Opportunity OS’s 7-agent resolved graph, delegation paths, and connected external Open Agentic Web peers.</p>
      </div>
      <div class="row">
        <a href="./agent-manifest.json" target="_blank" rel="noopener" class="btn btn-secondary btn-sm">Open manifest JSON</a>
        <a href="./network/agent-network.json" target="_blank" rel="noopener" class="btn btn-secondary btn-sm">Open network JSON</a>
      </div>
    </div>

    <div class="grid-2" style="grid-template-columns: 1.4fr 0.9fr; align-items:start;">
      <div class="stack">
        <div class="graph-canvas" style="padding:12px;">
          <svg viewBox="0 0 760 355" width="100%" aria-label="Interactive Agent Network Diagram">
            <!-- Internal delegation edges -->
            <line x1="350" y1="79" x2="110" y2="165" stroke="#9aa8bd" stroke-width="1.8" />
            <line x1="350" y1="79" x2="280" y2="165" stroke="#9aa8bd" stroke-width="1.8" />
            <line x1="350" y1="79" x2="438" y2="165" stroke="#9aa8bd" stroke-width="1.8" />
            <line x1="350" y1="79" x2="598" y2="165" stroke="#9aa8bd" stroke-width="1.8" />
            <line x1="350" y1="79" x2="360" y2="270" stroke="#9aa8bd" stroke-width="1.4" stroke-dasharray="4 4" />
            <line x1="350" y1="79" x2="545" y2="270" stroke="#9aa8bd" stroke-width="1.4" stroke-dasharray="4 4" />
            <!-- Peer link -->
            <line x1="110" y1="189" x2="110" y2="270" stroke="#145357" stroke-width="2.4" stroke-dasharray="6 4" />

            ${AGENT_NODES.map((n) => {
              const sel = selectedId === n.id;
              const isFront = n.type === 'front';
              return `
                <g class="graph-node ${sel ? 'selected' : ''}" data-action="select-node" data-node="${escapeHtml(n.id)}">
                  <rect x="${n.x - n.w / 2}" y="${n.y - n.h / 2}" width="${n.w}" height="${n.h}" rx="11"
                    fill="${isFront ? '#14213d' : '#ffffff'}" stroke="${isFront ? '#14213d' : '#cfc7b6'}" stroke-width="1.6" />
                  <text x="${n.x}" y="${n.y - 3}" text-anchor="middle" font-size="11.5" font-weight="700" fill="${isFront ? '#fff' : '#14213d'}">${escapeHtml(n.label)}</text>
                  <text x="${n.x}" y="${n.y + 12}" text-anchor="middle" font-size="9.5" fill="${isFront ? '#cbd5e7' : '#687387'}">${escapeHtml(n.role)}</text>
                </g>`;
            }).join('')}

            ${ctx.state.peers
              .slice(0, 1)
              .map((peer) => {
                const consent = ctx.state.peerConsents[peer.origin] || 'ask';
                const sel = selectedId === peer.id;
                return `
                <g class="graph-node ${sel ? 'selected' : ''}" data-action="select-node" data-node="${escapeHtml(peer.id)}">
                  <rect x="24" y="246" width="172" height="54" rx="11" fill="#e8f2f2" stroke="#145357" stroke-width="1.8" />
                  <text x="110" y="269" text-anchor="middle" font-size="11" font-weight="700" fill="#145357">${escapeHtml(peer.name)}</text>
                  <text x="110" y="285" text-anchor="middle" font-size="9.5" fill="#2e6265">Peer · Consent: ${escapeHtml(consent)}</text>
                </g>`;
              })
              .join('')}
          </svg>
        </div>

        <div class="card stack">
          <h3>Connected External Peer Networks</h3>
          ${ctx.state.peers
            .map((p) => {
              const consent = ctx.state.peerConsents[p.origin] || 'ask';
              return `
                <div class="card card-tight" style="background:var(--bg); box-shadow:none;">
                  <div class="row-between">
                    <div>
                      <strong>${escapeHtml(p.name)}</strong>
                      <div class="small muted"><code>${escapeHtml(p.manifestUrl)}</code></div>
                    </div>
                    <span class="badge ${consent === 'allow_session' ? 'badge-eligible' : consent === 'deny' ? 'badge-ineligible' : 'badge-demo'}">
                      ${escapeHtml(consent)}
                    </span>
                  </div>
                  <p class="small muted" style="margin:6px 0 10px;">${escapeHtml(p.description || '')}</p>
                  <div class="row">
                    <button type="button" class="btn btn-secondary btn-sm" data-action="inspect-peer" data-manifest="${escapeHtml(p.manifestUrl)}">Inspect Manifest (CORS)</button>
                    <button type="button" class="btn btn-primary btn-sm" data-action="set-peer-consent" data-origin="${escapeHtml(p.origin)}" data-decision="allow_session">Allow Session</button>
                    <button type="button" class="btn btn-ghost btn-sm" data-action="set-peer-consent" data-origin="${escapeHtml(p.origin)}" data-decision="ask">Reset to Ask</button>
                    ${!p.builtIn ? `<button type="button" class="btn btn-danger btn-sm" data-action="remove-peer" data-id="${escapeHtml(p.id)}">Remove</button>` : ''}
                  </div>
                </div>`;
            })
            .join('')}

          <div class="divider"></div>
          <form id="add-peer-form" class="row" style="gap:10px; align-items:flex-end;">
            <div class="field" style="flex:1; min-width:220px;">
              <label for="new-peer-url">Connect Compatible Peer Manifest URL</label>
              <input id="new-peer-url" type="url" placeholder="https://example.org/agent-manifest.json" required />
            </div>
            <button type="submit" class="btn btn-secondary">Verify &amp; Add Peer</button>
          </form>
        </div>
      </div>

      <div class="card stack">
        ${
          selectedAgent
            ? `
          <div class="row-between">
            <h3><code>${escapeHtml(selectedAgent.name)}</code></h3>
            <span class="badge badge-navy">${escapeHtml(selectedAgent.role)}</span>
          </div>
          <p class="small" style="color:var(--ink-secondary);">${escapeHtml(selectedAgent.instructions)}</p>
          <div>
            <div class="small" style="font-weight:700; margin-bottom:6px;">Capabilities</div>
            <div class="row" style="gap:6px;">
              ${(selectedAgent.capabilities || []).map((c) => `<span class="tag">${escapeHtml(c)}</span>`).join('')}
            </div>
          </div>
          <div>
            <div class="small" style="font-weight:700; margin-bottom:6px;">Delegated Agents / Tools</div>
            <div class="row" style="gap:6px;">
              ${(selectedAgent.tools || []).map((t) => `<span class="badge badge-local"><code>${escapeHtml(t)}</code></span>`).join('')}
            </div>
          </div>
          <div class="divider"></div>
          <div class="small" style="font-weight:700;">Declared I/O Schema</div>
          <pre class="code-box" style="max-height:240px;">${escapeHtml(JSON.stringify({ input: selectedAgent.input_schema, output: selectedAgent.output_schema }, null, 2))}</pre>`
            : selectedPeer
            ? `
          <div class="row-between">
            <h3>${escapeHtml(selectedPeer.name)}</h3>
            <span class="badge badge-peer">External Peer</span>
          </div>
          <p class="small muted">Origin: <code>${escapeHtml(selectedPeer.origin)}</code></p>
          <p class="small muted">Consent policy: <strong>${escapeHtml(ctx.state.peerConsents[selectedPeer.origin] || 'ask')}</strong></p>
          <pre class="code-box" style="max-height:280px;">${escapeHtml(ctx.inspectedPeerJson || 'Click "Inspect Manifest (CORS)" to fetch and validate the live peer manifest and resolved network JSON.')}</pre>`
            : `<p class="small muted">Select a node in the graph to inspect its role, capabilities, and schema.</p>`
        }
        ${
          selectedAgent && ctx.inspectedPeerJson
            ? `<div class="divider"></div><div class="small" style="font-weight:700;">Last Inspected Peer Manifest</div><pre class="code-box" style="max-height:200px;">${escapeHtml(ctx.inspectedPeerJson)}</pre>`
            : ''
        }
      </div>
    </div>

    <div class="grid-2" style="margin-top:20px;">
      <div class="card stack">
        <h3><code>agent-manifest.json</code> (Public)</h3>
        <pre class="code-box">${escapeHtml(JSON.stringify(ctx.localManifest || {}, null, 2))}</pre>
      </div>
      <div class="card stack">
        <h3><code>network/agent-network.json</code> (Resolved Graph)</h3>
        <pre class="code-box">${escapeHtml(JSON.stringify(ctx.localNetworkDef || {}, null, 2))}</pre>
      </div>
    </div>
  </div>`;
}

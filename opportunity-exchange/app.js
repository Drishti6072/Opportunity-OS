import { executeAgentNetwork, getManifest, getNetworkDefinition } from './runtime/agent-runtime.js';

function esc(value) {
  const div = document.createElement('div');
  div.textContent = value == null ? '' : String(value);
  return div.innerHTML;
}

let allItems = [];

function renderCatalog() {
  const q = document.getElementById('catalog-search').value.trim().toLowerCase();
  const cat = document.getElementById('catalog-category').value;
  const grid = document.getElementById('catalog-grid');

  const filtered = allItems.filter((item) => {
    if (cat && item.category !== cat) return false;
    if (!q) return true;
    const text = `${item.name} ${item.organiser} ${item.description} ${(item.tags || []).join(' ')}`.toLowerCase();
    return text.includes(q);
  });

  if (filtered.length === 0) {
    grid.innerHTML = `<div class="ex-card"><p class="ex-desc">No demonstration listings match your current filter.</p></div>`;
    return;
  }

  grid.innerHTML = filtered
    .map(
      (item) => `
    <article class="ex-card" id="listing-${esc(item.id)}">
      <div class="ex-card-top">
        <span class="ex-cat">${esc(item.category)}</span>
        <span class="ex-demo-tag">Demo Listing</span>
      </div>
      <h3>${esc(item.name)}</h3>
      <div class="ex-org">${esc(item.organiser)} · ${esc(item.location)}</div>
      <p class="ex-desc">${esc(item.description)}</p>
      <div class="ex-tags">
        ${(item.tags || []).slice(0, 5).map((t) => `<span class="ex-tag">${esc(t)}</span>`).join('')}
      </div>
      <div class="ex-meta">
        <span>Deadline: <strong>${esc(item.deadline)}</strong></span>
        <span>ID: <code>${esc(item.id)}</code></span>
      </div>
    </article>`
    )
    .join('');
}

async function init() {
  try {
    const [manifest, network, initialSearch] = await Promise.all([
      getManifest(),
      getNetworkDefinition(),
      executeAgentNetwork({ capability: 'search_opportunities', limit: 25 })
    ]);

    document.getElementById('manifest-preview').textContent = JSON.stringify(manifest, null, 2);
    document.getElementById('network-preview').textContent = JSON.stringify(network, null, 2);
    document.getElementById('stat-agents').textContent = String((network.agents || []).length);

    allItems = initialSearch.results || [];
    document.getElementById('stat-listings').textContent = String(allItems.length);
    renderCatalog();
  } catch (err) {
    document.getElementById('cors-status').textContent = 'Load Error';
    document.getElementById('manifest-preview').textContent = `Error: ${err.message}`;
  }

  document.getElementById('catalog-search').addEventListener('input', renderCatalog);
  document.getElementById('catalog-category').addEventListener('change', renderCatalog);

  document.getElementById('rt-run').addEventListener('click', async () => {
    const capability = document.getElementById('rt-capability').value;
    const input = document.getElementById('rt-query').value.trim();
    const outputEl = document.getElementById('rt-output');
    outputEl.textContent = 'Executing exchange_concierge...';
    try {
      const payload =
        capability === 'get_opportunity_details' || capability === 'check_stated_eligibility'
          ? { capability, opportunityId: input || 'ox-ai-agents-sprint-2027' }
          : { capability, query: input };
      const res = await executeAgentNetwork(payload);
      outputEl.textContent = JSON.stringify(res, null, 2);
    } catch (err) {
      outputEl.textContent = `Runtime error: ${err.message}`;
    }
  });
}

init();

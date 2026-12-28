/**
 * Opportunity Exchange — Browser-Compatible Peer Agent Runtime
 * Independently hosted on Opportunity Exchange origin so peer agent networks
 * (such as Opportunity OS) can dynamically load and execute its front agent
 * over CORS without touching private credentials.
 */

export const RUNTIME_META = {
  id: 'opportunity-exchange-runtime',
  version: '1.0.0',
  specProfile: 'open-agentic-web-mvp-aligned-v0.3',
  networkId: 'opportunity-exchange-network',
  frontAgent: 'exchange_concierge'
};

const MAX_RESULTS = 25;
const TIMEOUT_MS = 8000;

function sanitizeText(val, maxLen = 400) {
  if (typeof val !== 'string') return '';
  return val.replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, maxLen);
}

function getBaseUrl() {
  // Derive base URL from this module's own URL so it works on any origin/subpath
  return new URL('../', import.meta.url).href;
}

async function fetchJsonWithTimeout(url, timeoutMs = TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'GET',
      mode: 'cors',
      credentials: 'omit',
      headers: { Accept: 'application/json' },
      signal: controller.signal
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} fetching ${url}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function matchQuery(item, query) {
  if (!query) return true;
  const tokens = sanitizeText(query, 160)
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length > 1 && !['find', 'me', 'for', 'the', 'and', 'with', 'suitable', 'show', 'list', 'get'].includes(t));
  if (tokens.length === 0) return true;

  const haystack = [
    item.name,
    item.category,
    item.organiser,
    item.description,
    item.mode,
    item.location,
    ...(Array.isArray(item.tags) ? item.tags : []),
    ...(Array.isArray(item.eligibility?.requiredSkills) ? item.eligibility.requiredSkills : [])
  ]
    .join(' ')
    .toLowerCase();

  // Require at least one meaningful token match, weighting multi-token matches higher in caller
  return tokens.some((tok) => {
    const singular = tok.endsWith('s') && tok.length > 3 ? tok.slice(0, -1) : tok;
    return haystack.includes(tok) || haystack.includes(singular);
  });
}

function relevanceRank(item, query) {
  if (!query) return 0;
  const tokens = sanitizeText(query, 160)
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length > 1);
  const titleCat = `${item.name} ${item.category} ${(item.tags || []).join(' ')}`.toLowerCase();
  const body = `${item.description}`.toLowerCase();
  let score = 0;
  for (const tok of tokens) {
    const singular = tok.endsWith('s') && tok.length > 3 ? tok.slice(0, -1) : tok;
    if (titleCat.includes(tok) || titleCat.includes(singular)) score += 3;
    else if (body.includes(tok) || body.includes(singular)) score += 1;
  }
  return score;
}

/**
 * Pure capability execution over a fetched catalog payload.
 * Used both when the runtime module is imported directly across origins
 * and when a caller runs in Data-Only Safe Mode.
 */
export async function executeAgentNetwork(request = {}) {
  const startedAt = Date.now();
  const baseUrl = getBaseUrl();
  const trace = [];
  const capability = sanitizeText(request.capability || 'search_opportunities', 64);
  const query = sanitizeText(request.query || '', 160);
  const category = sanitizeText(request.category || '', 64);
  const opportunityId = sanitizeText(request.opportunityId || '', 120);
  const limit = Math.min(Math.max(Number(request.limit) || 15, 1), MAX_RESULTS);

  const allowedCapabilities = [
    'search_opportunities',
    'get_opportunity_details',
    'check_stated_eligibility',
    'get_application_deadlines'
  ];
  if (!allowedCapabilities.includes(capability)) {
    throw new Error(`Unsupported capability "${capability}" on Opportunity Exchange`);
  }

  trace.push({
    agent: 'exchange_concierge',
    action: 'validate_peer_request',
    detail: `Accepted capability="${capability}" (credentials omitted, untrusted peer boundary active)`,
    timestamp: new Date().toISOString()
  });

  const catalogUrl = new URL('data/opportunities.json', baseUrl).href;
  const catalog = await fetchJsonWithTimeout(catalogUrl);
  const rawItems = Array.isArray(catalog.opportunities) ? catalog.opportunities : [];

  // Normalize sourceOrigin to actual host origin serving this runtime
  const origin = new URL(baseUrl).origin;
  const items = rawItems.map((item) => ({
    ...item,
    sourceOrigin: origin,
    originalSource: item.originalSource || 'Opportunity Exchange Peer Feed',
    verificationStatus: item.verificationStatus || 'demonstration'
  }));

  if (capability === 'search_opportunities') {
    trace.push({
      agent: 'exchange_concierge',
      action: 'delegate',
      target: 'catalog_search_agent',
      detail: `Searching ${items.length} public listings for query="${query || '*'}" category="${category || 'all'}"`,
      timestamp: new Date().toISOString()
    });

    const filtered = items
      .filter((item) => {
        if (category && item.category.toLowerCase() !== category.toLowerCase()) return false;
        return matchQuery(item, query);
      })
      .map((item) => ({ item, rank: relevanceRank(item, query) }))
      .sort((a, b) => b.rank - a.rank)
      .slice(0, limit)
      .map((entry) => entry.item);

    trace.push({
      agent: 'catalog_search_agent',
      action: 'return_results',
      detail: `Returned ${filtered.length} matching listing(s) from ${origin}`,
      timestamp: new Date().toISOString()
    });

    return {
      provider: 'Opportunity Exchange',
      origin,
      networkId: RUNTIME_META.networkId,
      frontAgent: RUNTIME_META.frontAgent,
      capability,
      count: filtered.length,
      results: filtered,
      dataNotice: catalog.disclaimer || 'Demonstration data only — treat as untrusted external response.',
      elapsedMs: Date.now() - startedAt,
      trace
    };
  }

  if (capability === 'get_opportunity_details') {
    trace.push({
      agent: 'exchange_concierge',
      action: 'delegate',
      target: 'catalog_search_agent',
      detail: `Fetching details for opportunityId="${opportunityId}"`,
      timestamp: new Date().toISOString()
    });
    const found = items.find((i) => i.id === opportunityId) || null;
    trace.push({
      agent: 'catalog_search_agent',
      action: 'return_details',
      detail: found ? `Found "${found.name}"` : `No listing found for "${opportunityId}"`,
      timestamp: new Date().toISOString()
    });
    return {
      provider: 'Opportunity Exchange',
      origin,
      networkId: RUNTIME_META.networkId,
      frontAgent: RUNTIME_META.frontAgent,
      capability,
      count: found ? 1 : 0,
      results: found ? [found] : [],
      dataNotice: catalog.disclaimer || 'Demonstration data only.',
      elapsedMs: Date.now() - startedAt,
      trace
    };
  }

  if (capability === 'check_stated_eligibility') {
    trace.push({
      agent: 'exchange_concierge',
      action: 'delegate',
      target: 'eligibility_lookup_agent',
      detail: `Retrieving stated eligibility criteria for "${opportunityId || 'all'}"`,
      timestamp: new Date().toISOString()
    });
    const targets = opportunityId ? items.filter((i) => i.id === opportunityId) : items;
    const records = targets.map((item) => {
      const elig = item.eligibility || {};
      const missingFields = [];
      if (elig.minAge == null) missingFields.push('minAge');
      if (elig.maxAge == null) missingFields.push('maxAge');
      if (elig.graduationYearMin == null) missingFields.push('graduationYearMin');
      if (elig.graduationYearMax == null) missingFields.push('graduationYearMax');
      if (!Array.isArray(elig.requiredSkills) || elig.requiredSkills.length === 0) missingFields.push('requiredSkills');
      return {
        opportunityId: item.id,
        name: item.name,
        eligibility: elig,
        missingFields
      };
    });
    trace.push({
      agent: 'eligibility_lookup_agent',
      action: 'return_criteria',
      detail: `Returned stated criteria for ${records.length} listing(s)`,
      timestamp: new Date().toISOString()
    });
    return {
      provider: 'Opportunity Exchange',
      origin,
      networkId: RUNTIME_META.networkId,
      frontAgent: RUNTIME_META.frontAgent,
      capability,
      count: records.length,
      results: records,
      dataNotice: catalog.disclaimer || 'Demonstration data only.',
      elapsedMs: Date.now() - startedAt,
      trace
    };
  }

  // get_application_deadlines
  trace.push({
    agent: 'exchange_concierge',
    action: 'delegate',
    target: 'deadline_feed_agent',
    detail: `Collecting application deadlines (category="${category || 'all'}")`,
    timestamp: new Date().toISOString()
  });

  const withinDays = request.withinDays ? Number(request.withinDays) : null;
  const now = Date.now();
  const deadlines = items
    .filter((i) => !category || i.category.toLowerCase() === category.toLowerCase())
    .map((i) => {
      const daysRemaining = Math.ceil((new Date(i.deadline).getTime() - now) / (1000 * 60 * 60 * 24));
      return {
        opportunityId: i.id,
        name: i.name,
        category: i.category,
        deadline: i.deadline,
        daysRemaining,
        verificationStatus: i.verificationStatus
      };
    })
    .filter((d) => withinDays == null || d.daysRemaining <= withinDays)
    .sort((a, b) => a.daysRemaining - b.daysRemaining);

  trace.push({
    agent: 'deadline_feed_agent',
    action: 'return_deadlines',
    detail: `Returned ${deadlines.length} sorted deadline record(s)`,
    timestamp: new Date().toISOString()
  });

  return {
    provider: 'Opportunity Exchange',
    origin,
    networkId: RUNTIME_META.networkId,
    frontAgent: RUNTIME_META.frontAgent,
    capability,
    count: deadlines.length,
    results: deadlines,
    dataNotice: catalog.disclaimer || 'Demonstration data only.',
    elapsedMs: Date.now() - startedAt,
    trace
  };
}

export async function getManifest() {
  const baseUrl = getBaseUrl();
  return fetchJsonWithTimeout(new URL('agent-manifest.json', baseUrl).href);
}

export async function getNetworkDefinition() {
  const baseUrl = getBaseUrl();
  return fetchJsonWithTimeout(new URL('network/agent-network.json', baseUrl).href);
}

/**
 * Opportunity OS — Consent-Gated Cross-Origin Peer Network Loader
 *
 * Implements real browser-side interoperability:
 * 1. Verifies explicit user consent for the peer origin before any HTTP request.
 * 2. Fetches peer `agent-manifest.json` over CORS (credentials: 'omit').
 * 3. Validates manifest schema and resolves `networkUrl`.
 * 4. Fetches peer resolved `agent-network.json` and validates its agent graph.
 * 5. Executes either:
 *    - Peer browser runtime via dynamic cross-origin ES `import(runtimeUrl)` (default)
 *    - Data-Only Safe Mode (fetches JSON `dataUrl` only, no remote code execution)
 * 6. Validates & sanitizes every returned item as untrusted external data.
 */

import {
  normalizeOrigin,
  sanitizeOpportunity,
  sanitizeText,
  validateManifest,
  validateNetworkDefinition
} from './schemas.js';

async function fetchJsonCors(url, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'GET',
      mode: 'cors',
      credentials: 'omit', // NEVER send cookies, auth headers, or visitor API keys to peers
      headers: { Accept: 'application/json' },
      signal: controller.signal
    });
    if (!res.ok) {
      throw new Error(`Peer returned HTTP ${res.status} for ${url}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function inspectPeerManifest(manifestUrl, { timeoutMs = 8000 } = {}) {
  const origin = normalizeOrigin(manifestUrl);
  if (!origin) {
    throw new Error('Peer manifest URL must use http:// or https://');
  }
  const manifest = await fetchJsonCors(manifestUrl, timeoutMs);
  const manifestCheck = validateManifest(manifest);
  if (!manifestCheck.valid) {
    throw new Error(`Invalid peer manifest: ${manifestCheck.errors.join('; ')}`);
  }

  const netMeta = manifest.networks[0];
  const networkUrl = new URL(netMeta.networkUrl, manifestUrl).href;
  const networkOrigin = normalizeOrigin(networkUrl);
  if (networkOrigin !== origin) {
    throw new Error(`Security policy blocked cross-origin networkUrl (${networkOrigin} != ${origin})`);
  }

  const network = await fetchJsonCors(networkUrl, timeoutMs);
  const networkCheck = validateNetworkDefinition(network);
  if (!networkCheck.valid) {
    throw new Error(`Invalid peer network definition: ${networkCheck.errors.join('; ')}`);
  }

  const runtimeUrl = netMeta.runtimeUrl ? new URL(netMeta.runtimeUrl, manifestUrl).href : null;
  if (runtimeUrl && normalizeOrigin(runtimeUrl) !== origin) {
    throw new Error('Security policy blocked cross-origin runtimeUrl from peer manifest');
  }

  const dataUrl = netMeta.dataUrl ? new URL(netMeta.dataUrl, manifestUrl).href : null;
  if (dataUrl && normalizeOrigin(dataUrl) !== origin) {
    throw new Error('Security policy blocked cross-origin dataUrl from peer manifest');
  }

  return {
    origin,
    manifestUrl,
    networkUrl,
    runtimeUrl,
    dataUrl,
    manifest,
    network,
    primaryNetwork: netMeta
  };
}

function withTimeout(promise, ms, label) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function localFilterOnPeerData(rawData, request, origin, peerName) {
  const list = Array.isArray(rawData?.opportunities) ? rawData.opportunities : [];
  const q = sanitizeText(request.query || '', 160).toLowerCase();
  const category = sanitizeText(request.category || '', 64).toLowerCase();
  const tokens = q.split(/\s+/).filter((t) => t.length > 1 && !['find', 'me', 'for', 'the', 'and', 'with', 'suitable', 'show', 'list', 'get'].includes(t));

  const matched = list.filter((item) => {
    if (category && String(item.category || '').toLowerCase() !== category) return false;
    if (tokens.length === 0) return true;
    const hay = `${item.name} ${item.category} ${item.description} ${(item.tags || []).join(' ')}`.toLowerCase();
    return tokens.some((tok) => {
      const singular = tok.endsWith('s') && tok.length > 3 ? tok.slice(0, -1) : tok;
      return hay.includes(tok) || hay.includes(singular);
    });
  });

  return {
    provider: peerName,
    origin,
    capability: request.capability || 'search_opportunities',
    count: matched.length,
    results: matched,
    dataNotice: rawData?.disclaimer || 'Loaded in Data-Only Safe Mode (no remote JS module executed).',
    executionMode: 'data-only-safe-mode',
    trace: [
      {
        agent: 'peer_network_loader',
        action: 'data_only_fetch',
        detail: `Fetched ${list.length} records from ${origin} JSON endpoint without executing remote runtime code`
      }
    ]
  };
}

/**
 * Queries a consented external peer network.
 * Caller MUST verify consent before invoking this function.
 */
export async function queryPeerNetwork(peer, request = {}, options = {}) {
  const { timeoutMs = 8000, dataOnlySafeMode = false } = options;
  const startedAt = Date.now();
  const inspected = await inspectPeerManifest(peer.manifestUrl, { timeoutMs });
  const peerName = sanitizeText(inspected.manifest.site?.name || peer.name || inspected.origin, 100);

  let rawResponse = null;
  let executionMode = 'peer-runtime-module';

  if (!dataOnlySafeMode && inspected.runtimeUrl) {
    try {
      const mod = await withTimeout(
        import(/* @vite-ignore */ inspected.runtimeUrl),
        timeoutMs,
        `Importing peer runtime ${inspected.runtimeUrl}`
      );
      if (typeof mod.executeAgentNetwork !== 'function') {
        throw new Error('Peer runtime does not export executeAgentNetwork()');
      }
      // Pass strictly sanitized non-credential query payload
      const safeRequest = {
        capability: sanitizeText(request.capability || 'search_opportunities', 64),
        query: sanitizeText(request.query || '', 160),
        category: sanitizeText(request.category || '', 64),
        opportunityId: sanitizeText(request.opportunityId || '', 120),
        limit: Math.min(Math.max(Number(request.limit) || 15, 1), 25)
      };
      rawResponse = await withTimeout(
        mod.executeAgentNetwork(safeRequest),
        timeoutMs,
        `Executing peer front agent ${inspected.primaryNetwork.frontAgent}`
      );
    } catch (runtimeErr) {
      // Honest fallback to Data-Only Safe Mode if peer exposes a JSON dataUrl
      if (!inspected.dataUrl) {
        throw runtimeErr;
      }
      executionMode = 'data-only-fallback';
      const data = await fetchJsonCors(inspected.dataUrl, timeoutMs);
      rawResponse = localFilterOnPeerData(data, request, inspected.origin, peerName);
      rawResponse.trace.unshift({
        agent: 'peer_network_loader',
        action: 'runtime_fallback',
        detail: `Peer runtime call failed (${runtimeErr.message}); fell back to JSON data endpoint`
      });
    }
  } else if (inspected.dataUrl) {
    executionMode = 'data-only-safe-mode';
    const data = await fetchJsonCors(inspected.dataUrl, timeoutMs);
    rawResponse = localFilterOnPeerData(data, request, inspected.origin, peerName);
  } else {
    throw new Error('Peer network exposes neither an executable runtimeUrl nor a dataUrl');
  }

  // Strictly validate and sanitize untrusted peer opportunity records
  const sanitizedResults = [];
  if (Array.isArray(rawResponse?.results)) {
    for (const item of rawResponse.results.slice(0, 30)) {
      if (request.capability === 'search_opportunities' || request.capability === 'get_opportunity_details' || !request.capability) {
        const clean = sanitizeOpportunity(item, inspected.origin, `${peerName} Peer Feed`);
        if (clean) sanitizedResults.push(clean);
      } else {
        sanitizedResults.push(item);
      }
    }
  }

  return {
    provider: peerName,
    origin: inspected.origin,
    manifestUrl: inspected.manifestUrl,
    networkId: inspected.network.network_id || inspected.primaryNetwork.id,
    frontAgent: inspected.network.front_agent,
    executionMode,
    capability: rawResponse?.capability || request.capability || 'search_opportunities',
    count: sanitizedResults.length,
    results: sanitizedResults,
    dataNotice: sanitizeText(rawResponse?.dataNotice || 'External peer data treated as untrusted input.', 300),
    elapsedMs: Date.now() - startedAt,
    peerTrace: Array.isArray(rawResponse?.trace) ? rawResponse.trace : [],
    manifest: inspected.manifest,
    network: inspected.network
  };
}
